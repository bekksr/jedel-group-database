"""Validated product photo storage outside the fixed business database schema."""
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import FileResponse, Http404
from PIL import Image, UnidentifiedImageError
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Product
from .permissions import ReadOrWriteAccess

MAX_PHOTO_BYTES = 5 * 1024 * 1024
MAX_PHOTO_PIXELS = 24_000_000


def photo_storage_name(product_id):
    return f'product-images/{int(product_id)}.webp'


def photo_public_url(product_id):
    name = photo_storage_name(product_id)
    if not default_storage.exists(name):
        return None
    try:
        revision = int(default_storage.get_modified_time(name).timestamp() * 1000)
    except (NotImplementedError, OSError):
        revision = 1
    return f'/api/catalog/products/{int(product_id)}/photo/?v={revision}'


class ProductPhotoView(APIView):
    """Public GET; authenticated catalog managers can upload a bounded image."""
    parser_classes = [MultiPartParser, FormParser]
    http_method_names = ['get', 'post', 'head', 'options']
    action = 'upload_photo'

    def get_permissions(self):
        return [AllowAny()] if self.request.method in ('GET', 'HEAD', 'OPTIONS') else [ReadOrWriteAccess()]

    def get(self, request, pk):
        if not Product.objects.filter(pk=pk).exists():
            raise Http404
        try:
            photo = default_storage.open(photo_storage_name(pk), 'rb')
        except (FileNotFoundError, OSError):
            raise Http404 from None
        response = FileResponse(photo, content_type='image/webp')
        response['Cache-Control'] = 'public, max-age=3600'
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Disposition'] = 'inline; filename="product.webp"'
        return response

    def post(self, request, pk):
        product = Product.objects.filter(pk=pk).only('product_id').first()
        if product is None:
            raise Http404
        upload = request.FILES.get('photo')
        if upload is None:
            return Response({'photo': 'Choose an image file.'}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_PHOTO_BYTES:
            return Response({'photo': 'Image must be 5 MB or smaller.'}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        try:
            with Image.open(upload) as image:
                if image.format not in {'JPEG', 'PNG', 'WEBP'}:
                    raise ValueError('Choose a JPEG, PNG, or WebP image.')
                if image.width * image.height > MAX_PHOTO_PIXELS:
                    raise ValueError('Image dimensions are too large.')
                image.verify()
            upload.seek(0)
            with Image.open(upload) as image:
                image.load()
                clean = image.convert('RGBA' if 'A' in image.getbands() else 'RGB')
                content = BytesIO()
                clean.save(content, format='WEBP', quality=82, method=4)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
            message = str(error) if isinstance(error, ValueError) else 'Choose a valid JPEG, PNG, or WebP image.'
            return Response({'photo': message}, status=status.HTTP_400_BAD_REQUEST)

        name = photo_storage_name(product.pk)
        if default_storage.exists(name):
            default_storage.delete(name)
        default_storage.save(name, ContentFile(content.getvalue()))
        return Response({'photo_url': photo_public_url(product.pk)}, status=status.HTTP_200_OK)
