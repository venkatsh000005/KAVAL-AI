from unittest.mock import patch, MagicMock
from app.email_templates import render_email
from app import email_service


def test_all_templates_render_branded_table_and_plain_fallback():
    for name in ('welcome','cybercrime_alert','suspicious_login','officer_assignment','password_reset'):
        subject, plain, html = render_email(name, {'name':'Officer <Test>', 'action_url':'https://example.test'})
        assert subject and 'KAVAL AI' in html and '<table' in html and '#FFD700' in html
        assert '&lt;Test&gt;' in html and '<Test>' not in html
        assert plain and 'Confidential' in plain
    assert 'officer review' in render_email('cybercrime_alert', {})[1].lower()


def test_smtp_ssl_login_and_send():
    email_service.settings.SMTP_USERNAME = 'mock-user'
    email_service.settings.SMTP_PASSWORD = 'mock-secret'
    email_service.settings.SMTP_FROM_EMAIL = 'sender@example.test'
    with patch('app.email_service.smtplib.SMTP_SSL') as smtp_cls:
        smtp = MagicMock(); smtp_cls.return_value.__enter__.return_value = smtp
        email_service.send_template('to@example.test', 'welcome', {'name':'Test'})
        smtp.login.assert_called_once_with('mock-user', 'mock-secret')
        assert smtp.send_message.call_count == 1
