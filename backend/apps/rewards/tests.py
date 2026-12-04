from django.contrib.auth.models import User
from django.test import TestCase
from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from .models import DailyGameAttempt
from .views import quiz_answers, quiz_questions


class DailyGamesTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('daily-player', password='Test-daily-player-987!')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_quiz_round_answers_two_questions_awards_twenty_five_each_and_caps_at_three_attempts(self):
        day = timezone.localdate()
        state = self.client.get('/api/rewards/daily-games/?lang=ru')
        self.assertEqual(state.status_code, 200)
        self.assertEqual(set(state.data['games']), {'quiz', 'memory'})
        self.assertEqual(state.data['games']['quiz']['attempts_remaining'], 3)
        self.assertEqual(len(quiz_questions(day, 1, 'ru')), 2)
        for attempt_number in range(1, 4):
            started = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'quiz'}, format='json')
            self.assertEqual(started.status_code, 200)
            attempt_id = started.data['attempt']['id']
            response = self.client.post('/api/rewards/daily-games/', {'action': 'complete', 'game_key': 'quiz', 'attempt_id': attempt_id, 'answers': quiz_answers(day, attempt_number)}, format='json')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data['points_earned'], 50)
            self.assertEqual(response.data['attempt_number'], attempt_number)
        self.assertEqual(DailyGameAttempt.objects.filter(user=self.user, played_on=day, game_key='quiz').count(), 3)
        exhausted = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'quiz'}, format='json')
        self.assertEqual(exhausted.status_code, 429)
        self.assertEqual(self.client.get('/api/rewards/daily-games/').data['balance'], 150)

    def test_unauthenticated_users_cannot_claim_points(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get('/api/rewards/daily-games/').status_code, 401)
        self.assertEqual(self.client.post('/api/rewards/daily-games/', {'game_key': 'budget_math', 'answer': 0}, format='json').status_code, 401)

    def test_invalid_game_submission_does_not_create_an_attempt(self):
        response = self.client.post('/api/rewards/daily-games/', {'game_key': 'unknown', 'answer': 0}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(DailyGameAttempt.objects.exists())

    def test_quiz_is_localized_and_does_not_expose_answers(self):
        day = timezone.localdate()
        for language in ('en', 'ru', 'kk'):
            questions = quiz_questions(day, 1, language)
            self.assertEqual(len(questions), 2)
            self.assertNotIn('answer', questions[0])
            self.assertTrue(questions[0]['question'])
            self.assertEqual(len(questions[0]['choices']), 4)

    def test_memory_attempt_validates_all_pairs_and_awards_fixed_bonus_under_thirty_seconds(self):
        started = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'memory'}, format='json')
        self.assertEqual(started.status_code, 200)
        attempt = started.data['attempt']
        deck = attempt['challenge']['deck']
        self.assertEqual(sorted(deck), sorted(list(range(1, 9)) * 2))
        moves = []
        for value in range(1, 9):
            pair = [index for index, card in enumerate(deck) if card == value]
            moves.extend(pair)
        response = self.client.post('/api/rewards/daily-games/', {'action': 'complete', 'game_key': 'memory', 'attempt_id': attempt['id'], 'moves': moves, 'elapsed_ms': 29000}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['points_earned'], 200)
        self.assertTrue(response.data['under_time_limit'])

    def test_memory_attempt_automatically_completes_without_bonus_after_timeout(self):
        started = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'memory'}, format='json')
        attempt = DailyGameAttempt.objects.get(pk=started.data['attempt']['id'])
        attempt.created_at = timezone.now() - timedelta(seconds=31)
        attempt.save(update_fields=['created_at'])
        response = self.client.post('/api/rewards/daily-games/', {
            'action': 'complete', 'game_key': 'memory', 'attempt_id': attempt.pk,
            'moves': [0], 'elapsed_ms': 120000,
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['timed_out'])
        self.assertEqual(response.data['points_earned'], 0)
        attempt.refresh_from_db()
        self.assertTrue(attempt.completed)

    def test_loading_games_closes_stale_memory_attempt_and_allows_next_attempt(self):
        started = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'memory'}, format='json')
        attempt = DailyGameAttempt.objects.get(pk=started.data['attempt']['id'])
        attempt.created_at = timezone.now() - timedelta(seconds=31)
        attempt.save(update_fields=['created_at'])
        state = self.client.get('/api/rewards/daily-games/')
        self.assertEqual(state.status_code, 200)
        self.assertIsNone(state.data['games']['memory']['active'])
        self.assertEqual(state.data['games']['memory']['attempts_remaining'], 2)
        attempt.refresh_from_db()
        self.assertTrue(attempt.completed)
        self.assertEqual(attempt.points, 0)
        next_attempt = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'memory'}, format='json')
        self.assertEqual(next_attempt.status_code, 200)
        self.assertEqual(next_attempt.data['attempt']['attempt_number'], 2)

    def test_memory_attempt_requires_valid_complete_board(self):
        started = self.client.post('/api/rewards/daily-games/', {'action': 'start', 'game_key': 'memory'}, format='json')
        attempt = started.data['attempt']
        rejected = self.client.post('/api/rewards/daily-games/', {'action': 'complete', 'game_key': 'memory', 'attempt_id': attempt['id'], 'moves': [0, 0], 'elapsed_ms': 1000}, format='json')
        self.assertEqual(rejected.status_code, 400)
        self.assertFalse(DailyGameAttempt.objects.get(pk=attempt['id']).completed)
