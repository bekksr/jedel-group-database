from django.conf import settings
from django.db import models


class DailyGameAttempt(models.Model):
    """Non-business ledger for daily mini-game attempts."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    played_on = models.DateField()
    game_key = models.CharField(max_length=32)
    attempt_number = models.PositiveSmallIntegerField(default=1)
    points = models.PositiveSmallIntegerField(default=0)
    challenge_data = models.JSONField(default=dict)
    completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        db_table = 'rewards_daily_game_attempts'
        constraints = [models.UniqueConstraint(fields=['user', 'played_on', 'game_key', 'attempt_number'], name='uq_rewards_user_day_game_attempt')]
