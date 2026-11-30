"""Logging in with an email that has no account says so, instead of asking for a code that can never work."""


def test_unknown_email_is_told_to_sign_up(client):
    res = client.post("/api/auth/login", json={"email": "nobody@example.com"})
    assert res.status_code == 404
    assert "Create an account" in res.json()["detail"]


def test_signed_up_email_logs_in_with_the_code(client):
    assert client.post("/api/auth/signup", json={"email": "Meera@example.com", "display_name": "Meera"}).status_code == 202
    assert client.post("/api/auth/login", json={"email": "meera@example.com"}).status_code == 202
    res = client.post("/api/auth/verify-otp", json={"email": "meera@example.com", "code": "123456"})
    assert res.status_code == 200
    assert res.json()["user"]["email"] == "meera@example.com"
