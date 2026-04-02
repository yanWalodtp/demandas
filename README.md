# Demandas

Sistema para montar relatórios de atividades a partir de **commits do GitHub**: você informa repositórios (`owner/repo`), o **e-mail do autor** e um período; a API busca os commits na API do GitHub, monta uma tabela (data, repositório, mensagem, horas, observações) e permite **exportar em PDF**.

- **Backend:** Laravel 12 (PHP 8.2+), DomPDF, rotas em `/api`.
- **Frontend:** React 19 + TypeScript + Vite.

---

## Pré-requisitos

| Ferramenta | Uso |
|------------|-----|
| PHP **8.2+** | Backend |
| [Composer](https://getcomposer.org/) | Dependências PHP |
| Node.js **LTS** + npm | Frontend |
| Conta GitHub | [Personal Access Token](https://github.com/settings/tokens) com escopo **`repo`** (necessário para repositórios privados) |

---

## Clonar o repositório

```bash
git clone https://github.com/yanWalodtp/demandas.git
cd demandas
```

---

## Backend (Laravel)

Na pasta `backend/`:

### 1. Instalar dependências

```bash
cd backend
composer install
```

### 2. Ambiente

```bash
copy .env.example .env
php artisan key:generate
```

O projeto usa **SQLite** por padrão (veja `DB_CONNECTION=sqlite` no `.env`). Crie o arquivo do banco e rode as migrações (sessão e fila usam o banco):

```bash
# PowerShell (Windows)
New-Item -ItemType File -Force database\database.sqlite

php artisan migrate
```

Opcional: defina o token do GitHub no `.env` para não precisar colar na interface a cada uso:

```env
GITHUB_TOKEN=ghp_seu_token_aqui
```

Você pode ajustar também:

```env
GITHUB_API_BASE=https://api.github.com
```

### 3. Subir o servidor

```bash
php artisan serve
```

A API fica em **`http://localhost:8000`**. Os endpoints principais são:

- `POST /api/commits` — lista commits conforme repositórios, autor e datas
- `POST /api/commits/report-pdf` — gera o PDF do relatório

**CORS** já permite o frontend em `http://localhost:5173` (e outras origens configuradas em `config/cors.php`).

---

## Frontend (React + Vite)

Em outro terminal, na pasta `frontend/`:

### 1. Instalar e rodar

```bash
cd frontend
npm install
npm run dev
```

Abra **`http://localhost:5173`** no navegador.

### 2. URL da API (opcional)

Por padrão, em `localhost`, o app usa **`http://localhost:8000/api`**. Para outra URL (outra porta ou deploy), crie `frontend/.env.local`:

```env
VITE_API_BASE_URL=http://SEU_HOST:PORTA/api
```

Em produção, se o site não for servido de `localhost`, o código usa por padrão a API em `https://otsapi.orbicode.com.br/api` — ajuste com `VITE_API_BASE_URL` se necessário.

### 3. Token GitHub

Você pode informar o **Personal Access Token** na tela do app (e opcionalmente salvar nas configurações) **ou** deixar só no `.env` do backend como `GITHUB_TOKEN`.

---

## Resumo: rodar tudo em desenvolvimento

1. **Terminal 1 — backend:** `cd backend` → `composer install` → configurar `.env` → `php artisan migrate` → `php artisan serve`
2. **Terminal 2 — frontend:** `cd frontend` → `npm install` → `npm run dev`
3. Acessar **`http://localhost:5173`**, preencher token (se não estiver no `.env`), repositórios no formato `dono/repositorio`, e-mail do autor e período, depois **Carregar commits** e **Gerar PDF** conforme a interface.

---

## Scripts úteis

| Comando | Onde | Descrição |
|---------|------|-----------|
| `composer run dev` | `backend/` | Inicia servidor Laravel, fila, logs e Vite do Laravel (se usar o fluxo do `composer.json`) |
| `npm run build` | `frontend/` | Build de produção do React |
| `npm run preview` | `frontend/` | Preview do build |

Para apenas API + interface Vite separados, use `php artisan serve` e `npm run dev` como acima.

---

## Documentação adicional no repositório

- [`INSTRUCOES.md`](INSTRUCOES.md) — passo a passo histórico de montagem do sistema
- [`CONEXOES.md`](CONEXOES.md) — resumo das conexões entre backend e frontend

---

## Licença

O backend segue a licença do esqueleto Laravel (MIT), salvo indicação em contrário nos arquivos do projeto.
