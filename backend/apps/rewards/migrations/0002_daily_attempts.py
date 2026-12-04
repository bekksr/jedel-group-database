from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('rewards', '0001_initial')]

    operations = [
        migrations.RemoveConstraint(
            model_name='dailygameattempt',
            name='uq_rewards_user_day_game',
        ),
        migrations.AddField(
            model_name='dailygameattempt',
            name='attempt_number',
            field=models.PositiveSmallIntegerField(default=1),
        ),
        migrations.AddField(
            model_name='dailygameattempt',
            name='challenge_data',
            field=models.JSONField(default=dict),
        ),
        migrations.AddField(
            model_name='dailygameattempt',
            name='completed',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='dailygameattempt',
            name='completed_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddConstraint(
            model_name='dailygameattempt',
            constraint=models.UniqueConstraint(fields=('user', 'played_on', 'game_key', 'attempt_number'), name='uq_rewards_user_day_game_attempt'),
        ),
    ]
