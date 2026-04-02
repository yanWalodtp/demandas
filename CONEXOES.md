# Conexões necessárias para executar o sistema

Nada de banco de dados ou variáveis obrigatórias no código: só o que está abaixo.

---

## 1. Backend (Laravel)

| O quê | Onde | Obrigatório? |
|-------|------|--------------|
| **PHP** (8.1+) e **Composer** | Máquina | Sim |
| **Dependências** | `backend/` → `composer install` | Sim |
| **Chave da aplicação** | `backend/.env` → `APP_KEY` (gerar com `php artisan key:generate`) | Sim |
| **Token do GitHub** | Na tela do app (Configurações) **ou** em `backend/.env` como `GITHUB_TOKEN=ghp_xxx` | Um dos dois |
| **CORS** | Já configurado em `backend/config/cors.php` para `http://localhost:5173` | — |
| **Rotas da API** | Já registradas em `backend/bootstrap/app.php` (api) e `backend/routes/api.php` | — |

**Rodar o backend:**
```powershell
cd backend
php artisan serve
```
Deve responder em: `http://localhost:8000`

---

## 2. Frontend (React/Vite)

| O quê | Onde | Obrigatório? |
|-------|------|--------------|
| **Node.js** e **npm** | Máquina | Sim |
| **Dependências** | `frontend/` → `npm install` | Sim |
| **URL da API** | Em código: `frontend/src/App.tsx` → `API_BASE_URL = 'http://localhost:8000/api'` | Só mudar se o backend rodar em outra URL/porta |

**Rodar o frontend:**
```powershell
cd frontend
npm run dev
```
Deve abrir em: `http://localhost:5173`

---

## 3. O que **não** precisa

- Banco de dados (não usamos)
- Variáveis de ambiente além de `APP_KEY` e, opcionalmente, `GITHUB_TOKEN`
- Conta GitHub como dono do repositório: o sistema filtra pelos **seus** commits (email do autor), mesmo em repos de terceiros em que você participa

---

## 4. Resumo rápido

1. **Backend:** `cd backend` → `composer install` → `php artisan key:generate` → colocar `GITHUB_TOKEN` no `.env` (opcional se for preencher na tela) → `php artisan serve`
2. **Frontend:** `cd frontend` → `npm install` → `npm run dev`
3. Abrir o navegador em `http://localhost:5173`, preencher token (se não estiver no .env), repositórios, **email do autor** (o que aparece nos commits), **data inicial** e **data final** → Carregar commits.

Se algo falhar, confira se o backend está em `http://localhost:8000` e se o token tem permissão `repo` no GitHub.
