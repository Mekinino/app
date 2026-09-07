# Auth Testing Playbook (Parque Aquático Ribeiro dos Oliveiras)

Two auth modes coexist:
- Email/senha (JWT) via cookie `access_token`
- Google OAuth (Emergent) via cookie `session_token` + collection `user_sessions`

## Admin
- Email: mekinino@gmail.com
- Senha: Parque@2026
- Role: admin

## Email/senha API test
```
curl -c cookies.txt -X POST http://localhost:8001/api/auth/login -H "Content-Type: application/json" -d '{"email":"mekinino@gmail.com","password":"Parque@2026"}'
curl -b cookies.txt http://localhost:8001/api/auth/me
```

## Google session (browser) test
Create a fake session in mongo, then set cookie `session_token`:
```
mongosh --eval "
use('test_database');
var uid='user_testgoogle';
db.users.insertOne({id:uid,email:'g.test@example.com',name:'G Test',role:'customer',auth_provider:'google',created_at:new Date().toISOString()});
db.user_sessions.insertOne({user_id:uid,session_token:'test_session_google',expires_at:new Date(Date.now()+7*864e5).toISOString(),created_at:new Date().toISOString()});
"
```
Then set cookie session_token=test_session_google (domain of app, secure, sameSite None) and load /minha-conta.

Success: `/api/auth/me` returns user; dashboard loads (no redirect to /entrar).
