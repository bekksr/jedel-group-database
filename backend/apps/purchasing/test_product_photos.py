from io import BytesIO
from tempfile import TemporaryDirectory

from django.contrib.auth.models import Group, User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from .models import Product
from .tests import FixtureMixin


class ProductPhotoTests(FixtureMixin, TestCase):
    def setUp(self):
        self.seed()
        self.media = TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        self.settings = override_settings(MEDIA_ROOT=self.media.name)
        self.settings.enable()
        self.addCleanup(self.settings.disable)
        self.url = f'/api/catalog/products/{self.product.pk}/photo/'

    @staticmethod
    def image_upload(name='keyboard.png', fmt='PNG'):
        data = BytesIO()
        Image.new('RGB', (16, 16), (40, 80, 120)).save(data, format=fmt)
        return SimpleUploadedFile(name, data.getvalue(), content_type=f'image/{fmt.lower()}')

    def test_catalog_photo_upload_is_validated_converted_and_publicly_readable(self):
        admin = User.objects.create_user('photo-admin')
        admin.groups.add(Group.objects.get_or_create(name='System Administrator')[0])
        client = APIClient(); client.force_login(admin)
        response = client.post(self.url, {'photo': self.image_upload()}, format='multipart')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['photo_url'].startswith(self.url + '?v='))

        public = APIClient()
        image = public.get(self.url)
        self.assertEqual(image.status_code, 200)
        self.assertEqual(image['Content-Type'], 'image/webp')
        self.assertEqual(image['X-Content-Type-Options'], 'nosniff')
        self.assertTrue(b''.join(image.streaming_content).startswith(b'RIFF'))
        record = public.get('/api/catalog/products/').data['results'][0]
        self.assertEqual(record['photo_url'], response.data['photo_url'])
        self.assertIn('unit_price', record)
        self.assertNotIn('stock_quantity', record)
        self.assertNotIn('stock_quantity', record)

    def test_catalog_manager_can_upload_but_viewer_and_anonymous_cannot(self):
        buyer = User.objects.create_user('photo-buyer')
        buyer.groups.add(Group.objects.get_or_create(name='Purchasing Employee')[0])
        buyer_client = APIClient(); buyer_client.force_login(buyer)
        self.assertEqual(buyer_client.post(self.url, {'photo': self.image_upload()}, format='multipart').status_code, 200)

        viewer = User.objects.create_user('photo-viewer')
        viewer.groups.add(Group.objects.get_or_create(name='Analyst / Tester')[0])
        viewer_client = APIClient(); viewer_client.force_login(viewer)
        self.assertEqual(viewer_client.post(self.url, {'photo': self.image_upload()}, format='multipart').status_code, 403)
        self.assertEqual(APIClient().post(self.url, {'photo': self.image_upload()}, format='multipart').status_code, 401)

    def test_invalid_images_and_unknown_products_are_rejected(self):
        admin = User.objects.create_user('photo-invalid-admin')
        admin.groups.add(Group.objects.get_or_create(name='System Administrator')[0])
        client = APIClient(); client.force_login(admin)
        invalid = SimpleUploadedFile('not-an-image.png', b'plain text', content_type='image/png')
        self.assertEqual(client.post(self.url, {'photo': invalid}, format='multipart').status_code, 400)
        self.assertEqual(client.post(self.url, {}, format='multipart').status_code, 400)
        self.assertEqual(client.get('/api/catalog/products/999999/photo/').status_code, 404)
        self.assertFalse(Product.objects.filter(pk=999999).exists())

    def test_oversized_upload_is_rejected_before_image_decode(self):
        admin = User.objects.create_user('photo-size-admin')
        admin.groups.add(Group.objects.get_or_create(name='System Administrator')[0])
        client = APIClient(); client.force_login(admin)
        large = SimpleUploadedFile('large.png', b'x' * (5 * 1024 * 1024 + 1), content_type='image/png')
        self.assertEqual(client.post(self.url, {'photo': large}, format='multipart').status_code, 413)
