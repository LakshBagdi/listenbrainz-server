import hashlib
import json
import unittest
from unittest.mock import patch

import requests

from data.model.external_service import ExternalServiceType
from listenbrainz.domain.external_service import ExternalServiceError, ExternalServiceAPIError
from listenbrainz.domain.subsonic_server import SubsonicServerService, normalize_server_url
from listenbrainz.webserver.views.views_utils import get_current_subsonic_user


class SubsonicServerServiceTest(unittest.TestCase):
    @staticmethod
    def response(payload, status=200):
        response = requests.Response()
        response.status_code = status
        response.headers['Content-Type'] = 'application/json'
        response._content = json.dumps(payload).encode()
        return response

    def test_normalize_server_url(self):
        self.assertEqual(normalize_server_url(' https://music.example.com/ '), 'https://music.example.com')
        self.assertEqual(normalize_server_url('http://192.168.1.5:4747/gonic/'), 'http://192.168.1.5:4747/gonic')
        self.assertEqual(normalize_server_url('https://music.example.com/?x=1#top'), 'https://music.example.com')
        self.assertEqual(normalize_server_url('https://music.example.com/gonic/rest/'), 'https://music.example.com/gonic')
        self.assertEqual(normalize_server_url('HTTPS://music.example.com/REST'), 'https://music.example.com')
        self.assertEqual(normalize_server_url('https://music.example.com/restaurant'), 'https://music.example.com/restaurant')
        self.assertEqual(normalize_server_url('http://[::1]:4747/'), 'http://[::1]:4747')
        for url in ['music.example.com', 'ftp://music.example.com', 'https://', '', 'https://host:abc',
                    'https://user:pass@music.example.com', 'https://:4747']:
            with self.subTest(url=url), self.assertRaises(ExternalServiceError):
                normalize_server_url(url)

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.save_token')
    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_connection_stores_server_and_token_without_password(self, get, save):
        get.return_value = self.response({'subsonic-response': {'status': 'ok'}})
        auth = SubsonicServerService().connect_user(123, 'https://music.example.com/', ' user ', 'secret')
        self.assertEqual(auth['instance_url'], 'https://music.example.com')
        self.assertEqual(auth['username'], 'user')
        self.assertEqual(auth['md5_auth_token'], hashlib.md5(('secret' + auth['salt']).encode()).hexdigest())
        self.assertEqual(get.call_args.args[0], 'https://music.example.com/rest/ping')
        saved = save.call_args.kwargs
        self.assertEqual(saved['service'], ExternalServiceType.SUBSONIC)
        self.assertFalse(saved['record_listens'])
        self.assertEqual(json.loads(saved['access_token']), auth)
        self.assertNotIn('secret', str(saved))
        self.assertEqual(get_current_subsonic_user({'oauth_tokens': {'subsonic': saved}}), auth)

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.save_token')
    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_wrong_credentials_are_not_saved(self, get, save):
        get.return_value = self.response({'subsonic-response': {'status': 'failed', 'error': {'code': 40}}})
        with self.assertRaisesRegex(ExternalServiceError, 'Wrong username or password'):
            SubsonicServerService().connect_user(123, 'https://music.example.com', 'user', 'bad')
        save.assert_not_called()

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.save_token')
    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_server_without_token_login_gets_a_clear_message(self, get, save):
        for code in [41, 42]:
            with self.subTest(code=code):
                get.return_value = self.response({'subsonic-response': {'status': 'failed', 'error': {'code': code}}})
                with self.assertRaisesRegex(ExternalServiceError, 'does not support Subsonic token login'):
                    SubsonicServerService().connect_user(123, 'https://music.example.com', 'user', 'secret')
        save.assert_not_called()

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.save_token')
    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_http_errors_are_api_errors(self, get, save):
        get.return_value = self.response({}, status=404)
        with self.assertRaisesRegex(ExternalServiceAPIError, 'HTTP 404'):
            SubsonicServerService().connect_user(123, 'https://music.example.com', 'user', 'secret')
        save.assert_not_called()

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.save_token')
    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_unreachable_server_is_an_api_error_without_secrets(self, get, save):
        get.side_effect = requests.RequestException('failed ?t=secret-token&s=salt')
        with self.assertRaises(ExternalServiceAPIError) as error:
            SubsonicServerService().connect_user(123, 'https://music.example.com', 'user', 'secret')
        self.assertNotIn('secret', str(error.exception))
        save.assert_not_called()

    @patch('listenbrainz.domain.subsonic.requests.get')
    def test_invalid_url_or_missing_credentials_make_no_request(self, get):
        for args in [('music.example.com', 'user', 'secret'), ('https://music.example.com', ' ', 'secret'),
                     ('https://music.example.com', 'user', '')]:
            with self.subTest(args=args), self.assertRaises(ExternalServiceError):
                SubsonicServerService().connect_user(123, *args)
        get.assert_not_called()

    @patch('listenbrainz.domain.subsonic_server.external_service_oauth.delete_token')
    def test_disconnect(self, delete):
        SubsonicServerService().remove_user(123)
        self.assertEqual(delete.call_args.args[1:], (123, ExternalServiceType.SUBSONIC))

    def test_unconnected_global_props(self):
        self.assertEqual(get_current_subsonic_user(None), {})
        self.assertEqual(get_current_subsonic_user({'oauth_tokens': {}}), {})


class SubsonicConnectionViewsTest(unittest.TestCase):
    def setUp(self):
        from flask import Flask, jsonify
        from flask_login import LoginManager, UserMixin
        from listenbrainz.webserver.errors import APIError
        from listenbrainz.webserver.views.settings import settings_bp

        self.app = Flask(__name__)
        self.app.secret_key = 'test-secret'
        self.app.register_blueprint(settings_bp)
        self.app.register_error_handler(APIError, lambda error: (jsonify(error.to_dict()), error.status_code))
        login = LoginManager(self.app)
        user = UserMixin()
        user.id = 123
        login.user_loader(lambda user_id: user)
        self.client = self.app.test_client()
        self.email_check = patch('listenbrainz.webserver.views.settings._require_current_user_verified_email').start()
        self.service = patch('listenbrainz.webserver.views.settings.SubsonicServerService').start().return_value
        self.service.connect_user.return_value = {'instance_url': 'https://music.example.com', 'username': 'user',
                                                  'md5_auth_token': 'token', 'salt': 'salt'}
        self.addCleanup(patch.stopall)

    def login(self):
        with self.client.session_transaction() as session:
            session['_user_id'] = '123'
            session['_fresh'] = True

    def test_requires_login(self):
        for action in ['connect', 'disconnect']:
            response = self.client.post(f'/music-services/subsonic/{action}/', json={})
            self.assertEqual(response.status_code, 401)
        self.service.connect_user.assert_not_called()
        self.service.remove_user.assert_not_called()

    def test_connects_current_user(self):
        self.login()
        response = self.client.post('/music-services/subsonic/connect/', json={
            'host_url': 'https://music.example.com', 'username': 'user', 'password': 'secret', 'user_id': 999,
        })
        self.assertEqual(response.status_code, 200)
        self.service.connect_user.assert_called_once_with(123, 'https://music.example.com', 'user', 'secret')
        self.email_check.assert_called_once()

    def test_rejects_malformed_requests(self):
        self.login()
        for payload in [{}, ['url', 'user', 'secret'], {'host_url': 'https://music.example.com', 'username': 'user'},
                        {'host_url': 'https://music.example.com', 'username': 'user', 'password': 123},
                        {'host_url': 'https://music.example.com/' + 'x' * 1100, 'username': 'user', 'password': 'secret'}]:
            with self.subTest(payload=payload):
                response = self.client.post('/music-services/subsonic/connect/', json=payload)
                self.assertEqual(response.status_code, 400)
        response = self.client.post('/music-services/subsonic/connect/', data='{"password"',
                                    content_type='application/json')
        self.assertEqual(response.status_code, 400)
        self.service.connect_user.assert_not_called()

    def test_errors_map_to_400_and_503(self):
        self.login()
        payload = {'host_url': 'https://music.example.com', 'username': 'user', 'password': 'secret'}
        for error, status in [(ExternalServiceError('Wrong username or password.'), 400),
                              (ExternalServiceAPIError('Could not reach your Subsonic server.'), 503)]:
            with self.subTest(status=status):
                self.service.connect_user.side_effect = error
                response = self.client.post('/music-services/subsonic/connect/', json=payload)
                self.assertEqual(response.status_code, status)
                self.assertEqual(response.json['error'], str(error))

    def test_disconnect(self):
        self.login()
        response = self.client.post('/music-services/subsonic/disconnect/', json={})
        self.assertEqual(response.status_code, 200)
        self.service.remove_user.assert_called_once_with(123)
