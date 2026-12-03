import secrets
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import APIException, NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .models import DailyGameAttempt


QUIZ = [
    {'question': {'en': 'Which purchase order status confirms that goods were received?', 'ru': 'Какой статус заказа подтверждает, что товары получены?', 'kk': 'Тауардың қабылданғанын қай тапсырыс күйі растайды?'}, 'choices': {'en': ['Pending', 'Approved', 'Delivered', 'Cancelled'], 'ru': ['Ожидает', 'Одобрен', 'Доставлен', 'Отменён'], 'kk': ['Күтуде', 'Бекітілді', 'Жеткізілді', 'Болдырылмады']}, 'answer': 2},
    {'question': {'en': 'What should you compare when reviewing supplier offers?', 'ru': 'Что нужно сравнивать при выборе предложения поставщика?', 'kk': 'Жеткізуші ұсыныстарын бағалағанда нені салыстыру керек?'}, 'choices': {'en': ['Total cost and matching specifications', 'Supplier name only', 'The longest product title', 'Oldest file name'], 'ru': ['Полную стоимость и совпадение характеристик', 'Только название поставщика', 'Самое длинное название товара', 'Имя самого старого файла'], 'kk': ['Толық құн мен сипаттамалардың сәйкестігін', 'Тек жеткізушінің атауын', 'Ең ұзын тауар атауын', 'Ең ескі файл атауын']}, 'answer': 0},
    {'question': {'en': 'When should warehouse stock decrease in this system?', 'ru': 'Когда в этой системе уменьшается складской остаток?', 'kk': 'Бұл жүйеде қоймадағы қалдық қашан азаяды?'}, 'choices': {'en': ['When a product is searched', 'After a delivery is confirmed', 'When an order is drafted', 'At login'], 'ru': ['При поиске товара', 'После подтверждения поставки', 'При создании черновика заказа', 'При входе в систему'], 'kk': ['Тауарды іздегенде', 'Жеткізу расталғаннан кейін', 'Тапсырыс жобасын жасағанда', 'Жүйеге кіргенде']}, 'answer': 1},
    {'question': {'en': 'Which order state normally comes before Delivered?', 'ru': 'Какой статус заказа обычно предшествует доставке?', 'kk': 'Жеткізілді күйінің алдында әдетте қай тапсырыс күйі болады?'}, 'choices': {'en': ['Cancelled', 'Approved', 'Pending review', 'Draft'], 'ru': ['Отменён', 'Одобрен', 'Ожидает проверки', 'Черновик'], 'kk': ['Болдырылмады', 'Бекітілді', 'Тексеруді күтуде', 'Жоба']}, 'answer': 1},
]

GAME_KEYS = ('quiz', 'memory')
ATTEMPTS_PER_DAY = 3
MEMORY_TIME_LIMIT_MS = 30_000
MEMORY_SERVER_GRACE_SECONDS = 32
MAX_MEMORY_ELAPSED_MS = 86_400_000


class RewardsUnavailable(APIException):
    status_code = 503
    default_detail = 'Daily bonuses are not enabled for this database yet. Apply the reviewed rewards migration first.'


class AttemptsExhausted(APIException):
    status_code = 429
    default_detail = 'No attempts remain for this game today.'


def localized(language, en, ru, kk):
    return {'en': en, 'ru': ru, 'kk': kk}.get(language, en)


def quiz_questions(day, attempt_number, language='en'):
    lang = language if language in ('en', 'ru', 'kk') else 'en'
    first = (day.toordinal() + (attempt_number - 1) * 2) % len(QUIZ)
    return [{'question': row['question'][lang], 'choices': row['choices'][lang]} for row in (QUIZ[first], QUIZ[(first + 1) % len(QUIZ)])]


def quiz_answers(day, attempt_number):
    first = (day.toordinal() + (attempt_number - 1) * 2) % len(QUIZ)
    return [QUIZ[first]['answer'], QUIZ[(first + 1) % len(QUIZ)]['answer']]


def challenge_for(attempt, language='en'):
    if attempt.game_key == 'quiz':
        return {'questions': quiz_questions(attempt.played_on, attempt.attempt_number, language)}
    return {'deck': attempt.challenge_data['deck']}


def attempt_payload(attempt, language='en'):
    return {'id': attempt.pk, 'attempt_number': attempt.attempt_number,
            'started_at': attempt.created_at.isoformat(), 'challenge': challenge_for(attempt, language)}


def state_for(user, day, language):
    all_attempts = DailyGameAttempt.objects.filter(user=user)
    balance = all_attempts.aggregate(total=Sum('points'))['total'] or 0
    dates = set(all_attempts.values_list('played_on', flat=True).distinct())
    streak = 0
    cursor = day if day in dates else day - timedelta(days=1)
    while cursor in dates:
        streak += 1
        cursor -= timedelta(days=1)
    attempts = DailyGameAttempt.objects.filter(user=user, played_on=day)
    definitions = {
        'quiz': (localized(language, 'Two-question quiz', 'Викторина из двух вопросов', 'Екі сұрақтық викторина'),
                 localized(language, 'Answer both questions. Earn 25 points for each correct answer.', 'Ответьте на два вопроса: 25 баллов за каждый правильный ответ.', 'Екі сұраққа жауап беріңіз. Әр дұрыс жауапқа 25 ұпай беріледі.')),
        'memory': (localized(language, 'Memory match · 4 × 4', 'Найди пары · 4 × 4', 'Жұптарды тап · 4 × 4'),
                   localized(language, 'Match all 8 pairs. Finish within 30 seconds to earn 200 points.', 'Найдите все 8 пар за 30 секунд и получите 200 баллов.', '8 жұпты сәйкестендіріңіз. 30 секундта аяқтасаңыз, 200 ұпай аласыз.')),
    }
    games = {}
    for key in GAME_KEYS:
        game_attempts = attempts.filter(game_key=key)
        used = game_attempts.count()
        active = game_attempts.filter(completed=False).order_by('-attempt_number').first()
        title, description = definitions[key]
        games[key] = {'title': title, 'description': description, 'attempts_used': used,
                      'attempts_remaining': max(0, ATTEMPTS_PER_DAY - used),
                      'active': attempt_payload(active, language) if active else None}
    return {'balance': balance, 'streak': streak, 'games': games}


def validate_moves(deck, moves):
    if not isinstance(moves, list) or not moves or len(moves) > 1024 or len(moves) % 2:
        raise ValidationError({'moves': 'Submit the complete sequence of card flips.'})
    if any(isinstance(value, bool) or not isinstance(value, int) or not 0 <= value < 16 for value in moves):
        raise ValidationError({'moves': 'Card positions must be between 0 and 15.'})
    matched = set()
    for offset in range(0, len(moves), 2):
        first, second = moves[offset:offset + 2]
        if first == second or first in matched or second in matched:
            raise ValidationError({'moves': 'The flip sequence contains an invalid card selection.'})
        if deck[first] == deck[second]:
            matched.update((first, second))
    if len(matched) != 16:
        raise ValidationError({'moves': 'Match all eight pairs before submitting.'})


class GameThrottle(UserRateThrottle):
    scope = 'daily_games'
    rate = '30/min'


class DailyGamesView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [GameThrottle]

    @staticmethod
    def ensure_installed():
        required = {'attempt_number', 'challenge_data', 'completed', 'completed_at'}
        with connection.cursor() as cursor:
            try:
                columns = {column.name for column in connection.introspection.get_table_description(cursor, 'rewards_daily_game_attempts')}
            except Exception:
                raise RewardsUnavailable() from None
        if not required <= columns:
            raise RewardsUnavailable()

    def get(self, request):
        self.ensure_installed()
        day = timezone.localdate()
        now = timezone.now()
        DailyGameAttempt.objects.filter(
            user=request.user, played_on=day, game_key='memory', completed=False,
            created_at__lte=now - timedelta(milliseconds=MEMORY_TIME_LIMIT_MS),
        ).update(points=0, completed=True, completed_at=now)
        language = request.query_params.get('lang', 'en')
        state = state_for(request.user, day, language)
        return Response({'date': day.isoformat(), 'balance': state['balance'], 'streak': state['streak'],
                 'daily_limit': 750, 'games': state['games']})

    def post(self, request):
        self.ensure_installed()
        data = request.data
        if not isinstance(data, dict) or data.get('game_key') not in GAME_KEYS or data.get('action') not in ('start', 'complete'):
            raise ValidationError('Choose a game and a valid action.')
        day = timezone.localdate()
        game_key, action = data['game_key'], data['action']
        language = request.query_params.get('lang', 'en')
        if action == 'start':
            if set(data) != {'action', 'game_key'}:
                raise ValidationError('Starting a game accepts only its game key.')
            with transaction.atomic():
                get_user_model().objects.select_for_update().get(pk=request.user.pk)
                attempts = DailyGameAttempt.objects.filter(user=request.user, played_on=day, game_key=game_key)
                active = attempts.filter(completed=False).order_by('-attempt_number').first()
                if active:
                    return Response({'attempt': attempt_payload(active, language), 'state': state_for(request.user, day, language)})
                used = attempts.count()
                if used >= ATTEMPTS_PER_DAY:
                    raise AttemptsExhausted()
                number = used + 1
                challenge_data = {}
                if game_key == 'memory':
                    deck = list(range(1, 9)) * 2
                    secrets.SystemRandom().shuffle(deck)
                    challenge_data['deck'] = deck
                attempt = DailyGameAttempt.objects.create(user=request.user, played_on=day, game_key=game_key,
                                                          attempt_number=number, challenge_data=challenge_data)
            return Response({'attempt': attempt_payload(attempt, language), 'state': state_for(request.user, day, language)})

        expected = {'action', 'game_key', 'attempt_id', 'answers'} if game_key == 'quiz' else {'action', 'game_key', 'attempt_id', 'moves', 'elapsed_ms'}
        if set(data) != expected or isinstance(data.get('attempt_id'), bool) or not isinstance(data.get('attempt_id'), int):
            raise ValidationError('Provide the complete answer for this attempt.')
        with transaction.atomic():
            try:
                attempt = DailyGameAttempt.objects.select_for_update().get(
                    pk=data['attempt_id'], user=request.user, played_on=day, game_key=game_key)
            except DailyGameAttempt.DoesNotExist:
                raise NotFound('This game attempt is no longer available.') from None
            if attempt.completed:
                raise ValidationError('This game attempt was already completed.')
            if game_key == 'quiz':
                answers = data['answers']
                if not isinstance(answers, list) or len(answers) != 2 or any(
                        isinstance(value, bool) or not isinstance(value, int) or not 0 <= value < 4 for value in answers):
                    raise ValidationError({'answers': 'Choose one option for each question.'})
                expected_answers = quiz_answers(day, attempt.attempt_number)
                correct = [given == target for given, target in zip(answers, expected_answers)]
                # A quiz round has two questions; award 25 points per correct answer.
                points = sum(correct) * 25
                result = {'correct_answers': correct}
                attempt.challenge_data = {'answers': answers, 'correct_answers': correct}
            else:
                moves, elapsed = data['moves'], data['elapsed_ms']
                # A browser may reopen an attempt long after it expired. Accept
                # its elapsed time so the stale attempt can be closed for zero points.
                if isinstance(elapsed, bool) or not isinstance(elapsed, int) or not 0 <= elapsed <= MAX_MEMORY_ELAPSED_MS:
                    raise ValidationError({'elapsed_ms': 'Enter a valid elapsed time.'})
                server_seconds = (timezone.now() - attempt.created_at).total_seconds()
                if not isinstance(moves, list) or len(moves) > 1024 or any(
                        isinstance(value, bool) or not isinstance(value, int) or not 0 <= value < 16 for value in moves):
                    raise ValidationError({'moves': 'Card positions must be between 0 and 15.'})
                timed_out = elapsed >= MEMORY_TIME_LIMIT_MS or server_seconds >= MEMORY_TIME_LIMIT_MS / 1000
                if len(moves) % 2 and not timed_out:
                    raise ValidationError({'moves': 'Submit the complete sequence of card flips.'})
                board_complete = False
                if moves and len(moves) % 2 == 0:
                    try:
                        validate_moves(attempt.challenge_data.get('deck', []), moves)
                        board_complete = True
                    except ValidationError:
                        if not timed_out:
                            raise
                elif not timed_out:
                    raise ValidationError({'moves': 'Match all eight pairs before submitting.'})
                earned = board_complete and elapsed <= MEMORY_TIME_LIMIT_MS and server_seconds <= MEMORY_SERVER_GRACE_SECONDS
                # The fixed card-match award is earned only for a complete board
                # finished within the server-validated 30-second window.
                points = 200 if earned else 0
                result = {'under_time_limit': earned, 'timed_out': timed_out, 'elapsed_ms': elapsed}
                attempt.challenge_data = {'deck': attempt.challenge_data['deck'], 'moves': moves}
            attempt.points = points
            attempt.completed = True
            attempt.completed_at = timezone.now()
            attempt.save(update_fields=['points', 'completed', 'completed_at', 'challenge_data'])
        state = state_for(request.user, day, language)
        return Response({'attempt_number': attempt.attempt_number, 'points_earned': points, 'balance': state['balance'],
                         'streak': state['streak'], **result, 'state': state})
