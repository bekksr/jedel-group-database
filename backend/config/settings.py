import os
import secrets
from pathlib import Path
from urllib.parse import urlsplit
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
from .local_environment import load_environment
if os.getenv('JEDEL_LOAD_DOTENV', 'true').lower() != 'false':
    load_environment(BASE_DIR / '.env')
DEBUG = os.getenv('DJANGO_DEBUG', 'false').lower() == 'true'
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', '')
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured('Set DJANGO_SECRET_KEY when DJANGO_DEBUG=false.')
    # Ephemeral development key: no stored or shared credentials.
    SECRET_KEY = secrets.token_urlsafe(64)

def env_list(name, default):
    return [value.strip() for value in os.getenv(name, default).split(',') if value.strip()]

ALLOWED_HOSTS = env_list('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1,[::1]')
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'rest_framework',
    'corsheaders',
    'apps.purchasing.apps.PurchasingConfig',
    'apps.rewards.apps.RewardsConfig',
]
if ((os.getenv('JEDEL_ISOLATED_DEVELOPMENT') == '1' and os.getenv('DB_NAME', '').strip() == 'jedel_dev')
        or os.getenv('JEDEL_ISOLATED_TESTS') == '1'):
    INSTALLED_APPS.append('apps.demo_identity')
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'apps.purchasing.api.middleware.ApiCachePolicyMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'apps.purchasing.admin_availability.AdminAvailabilityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
]
ROOT_URLCONF = 'config.urls'
TEMPLATES = [{'BACKEND': 'django.template.backends.django.DjangoTemplates', 'APP_DIRS': True, 'OPTIONS': {'context_processors': ['django.template.context_processors.request', 'django.contrib.auth.context_processors.auth', 'django.contrib.messages.context_processors.messages']}}]
STATIC_URL = 'static/'
AUTH_PASSWORD_VALIDATORS = [{'NAME': 'django.contrib.auth.password_validation.' + name} for name in ['UserAttributeSimilarityValidator', 'MinimumLengthValidator', 'CommonPasswordValidator', 'NumericPasswordValidator']]
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_AGE = 1800
SESSION_SAVE_EVERY_REQUEST = True
CSRF_COOKIE_SAMESITE = 'Lax'
WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.getenv('DB_NAME', 'jedel_group_db').strip(),
        'HOST': os.getenv('DB_HOST', '127.0.0.1').strip(),
        'PORT': os.getenv('DB_PORT', '5432').strip(),
        # A missing password must fail rather than fall back to a local account.
        'USER': os.getenv('DB_USER', '').strip(),
        'PASSWORD': os.getenv('DB_PASSWORD', ''),
        'OPTIONS': {'connect_timeout': 5, 'passfile': '', 'sslmode': os.getenv('DB_SSLMODE', 'prefer')},
    },
}
CORS_ALLOWED_ORIGINS = env_list('CORS_ALLOWED_ORIGINS', 'http://localhost:4200,http://127.0.0.1:4200')
CORS_URLS_REGEX = r'^/api/.*$'
try:
    NUM_PROXIES = int(os.getenv('NUM_PROXIES', '0'))
except ValueError as exc:
    raise ImproperlyConfigured('NUM_PROXIES must be a nonnegative integer.') from exc
if NUM_PROXIES < 0:
    raise ImproperlyConfigured('NUM_PROXIES must be a nonnegative integer.')
REST_FRAMEWORK = {
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated', 'apps.purchasing.api.permissions.ReadOrWriteAccess'],
    'DEFAULT_AUTHENTICATION_CLASSES': ['apps.purchasing.api.authentication.AccountSessionAuthentication'],
    'EXCEPTION_HANDLER': 'apps.purchasing.api.exceptions.exception_handler',
    'DEFAULT_PARSER_CLASSES': ['apps.purchasing.api.parsers.LimitedJSONParser'],
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 25,
    'DEFAULT_THROTTLE_RATES': {'daily_games': '30/min'},
    # Ignore client-supplied X-Forwarded-For unless a trusted proxy count is configured.
    'NUM_PROXIES': NUM_PROXIES,
    'TEST_REQUEST_DEFAULT_FORMAT': 'json',
}
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Qyzylorda'
USE_I18N = True
USE_TZ = True
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Credential roles are enforced by Django; none require schema changes.
ERP_READ_TOKEN = os.getenv('ERP_READ_TOKEN', '')       # Viewer (legacy alias)
ERP_WRITE_TOKEN = os.getenv('ERP_WRITE_TOKEN', '')     # Admin (legacy alias)
ERP_BUYER_TOKEN = os.getenv('ERP_BUYER_TOKEN', '')
ERP_APPROVER_TOKEN = os.getenv('ERP_APPROVER_TOKEN', '')
configured_tokens = [token for token in (ERP_READ_TOKEN, ERP_WRITE_TOKEN, ERP_BUYER_TOKEN, ERP_APPROVER_TOKEN) if token]
if any(len(token) < 32 or any(char.isspace() for char in token) for token in configured_tokens):
    raise ImproperlyConfigured('API tokens must have at least 32 characters and no whitespace.')
if len(configured_tokens) != len(set(configured_tokens)):
    raise ImproperlyConfigured('Each credential role must have a distinct API token.')
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
CORS_ALLOW_CREDENTIALS = False
SECURE_CONTENT_TYPE_NOSNIFF = True
if not DEBUG:
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    # Domain-wide HSTS/preload require explicit ownership and deployment review.
    SECURE_HSTS_INCLUDE_SUBDOMAINS = os.getenv('DJANGO_HSTS_INCLUDE_SUBDOMAINS', 'false').lower() == 'true'
    SECURE_HSTS_PRELOAD = os.getenv('DJANGO_HSTS_PRELOAD', 'false').lower() == 'true'
TEST_RUNNER = 'config.test_runner.IsolatedPostgresRunner'
DATABASES['default']['TEST'] = {'NAME': os.getenv('TEST_DB_NAME', 'test_jedel_api')}

X_FRAME_OPTIONS = 'DENY'
SECURE_REFERRER_POLICY = 'same-origin'

# Product photos live in file storage, outside the four shared business tables.
MEDIA_ROOT = Path(os.getenv('MEDIA_ROOT', BASE_DIR / 'media')).resolve()
MEDIA_URL = '/media/'

CSRF_TRUSTED_ORIGINS = env_list('CSRF_TRUSTED_ORIGINS', 'http://localhost:4200,http://127.0.0.1:4200' if DEBUG else '')

# Password recovery links always use an explicitly configured frontend origin;
# they are never derived from the incoming Host header.
FRONTEND_BASE_URL = os.getenv('FRONTEND_BASE_URL', 'http://localhost:4200' if DEBUG else '').strip().rstrip('/')
if not FRONTEND_BASE_URL:
    raise ImproperlyConfigured('Set FRONTEND_BASE_URL to the public frontend origin.')
frontend_url = urlsplit(FRONTEND_BASE_URL)
if frontend_url.scheme not in ('http', 'https') or not frontend_url.netloc or frontend_url.username or frontend_url.password or frontend_url.query or frontend_url.fragment:
    raise ImproperlyConfigured('FRONTEND_BASE_URL must be an absolute http(s) origin without credentials, query, or fragment.')
if not DEBUG and frontend_url.scheme != 'https':
    raise ImproperlyConfigured('FRONTEND_BASE_URL must use HTTPS when DJANGO_DEBUG=false.')

EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com').strip()
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'true').lower() == 'true'
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '').strip()
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER or 'Jedel.Group <noreply@localhost>').strip()
PASSWORD_RESET_TIMEOUT = int(os.getenv('PASSWORD_RESET_TIMEOUT', '1800'))
if PASSWORD_RESET_TIMEOUT <= 0:
    raise ImproperlyConfigured('PASSWORD_RESET_TIMEOUT must be a positive number of seconds.')
if not DEBUG and not EMAIL_USE_TLS:
    raise ImproperlyConfigured('EMAIL_USE_TLS must be enabled when DJANGO_DEBUG=false.')
if not DEBUG and (EMAIL_HOST != 'smtp.gmail.com' or EMAIL_PORT != 587 or not EMAIL_HOST_USER or not EMAIL_HOST_PASSWORD or not DEFAULT_FROM_EMAIL):
    raise ImproperlyConfigured('Configure Gmail SMTP host, port, account, app password, and sender before production startup.')

AUTHENTICATION_BACKENDS = ['apps.purchasing.account_backend.EmailOrUsernameBackend']
# Groq-only optional conversation/tool planner; local ERP tools work without it.
REDIS_URL = os.getenv('REDIS_URL', '').strip()
if REDIS_URL:
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': REDIS_URL,
                          'OPTIONS': {'socket_connect_timeout': 2, 'socket_timeout': 2}}}
else:
    # Local development fallback. Set REDIS_URL for shared limits across workers.
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'jedel-local-cache'}}

AI_ENABLED = os.getenv('AI_ENABLED', 'false').lower() == 'true'
AI_PROVIDER = os.getenv('AI_PROVIDER', 'groq')
AI_MODEL = os.getenv('AI_MODEL', 'openai/gpt-oss-20b').strip()
GROQ_API_KEY = os.getenv('GROQ_API_KEY', '')
AI_TIMEOUT_SECONDS = min(30, max(1, int(os.getenv('AI_TIMEOUT_SECONDS', '15'))))
# Keep a usable long-form answer budget when older local env files set 768;
# permit an operator to raise it further without exceeding the app's 4096 cap.
AI_MAX_OUTPUT_TOKENS = min(4096, max(2048, int(os.getenv('AI_MAX_OUTPUT_TOKENS', '2048'))))
AI_DAILY_CALL_LIMIT = min(1000, max(500, int(os.getenv('AI_DAILY_CALL_LIMIT', '500'))))
AI_USER_DAILY_CALL_LIMIT = min(100, max(60, int(os.getenv('AI_USER_DAILY_CALL_LIMIT', '60'))))
AI_CHAT_REQUESTS_PER_MINUTE = min(20, max(10, int(os.getenv('AI_CHAT_REQUESTS_PER_MINUTE', '10'))))
