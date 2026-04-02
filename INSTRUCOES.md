### Sistema de tarefas a partir de commits (Laravel + React)

Este arquivo explica como você pode criar o backend em **Laravel** e o frontend em **React (Vite)**, e fazer as conexões necessárias para o sistema que:

- Lê commits de **múltiplos repositórios privados** no GitHub.
- Filtra pelos commits de um **email de autor específico**.
- Gera uma **tabela semanal ou quinzenal** com: Data, Tarefa/atividade, Horas (8h) e Observações.
- Permite gerar um **PDF** com o relatório.

Use estes passos como um “passo a passo de instalação”.

---

### 1. Pré-requisitos

- PHP 8.1+ com **Composer** instalado.
- Node.js (LTS) com **npm** ou **yarn**.
- Git instalado.
- Acesso à sua conta GitHub e permissão nos repositórios privados.

---

### 2. Criar o backend Laravel

1. No terminal, vá até a pasta onde você quer o backend (por exemplo, ao lado desta pasta `demandas`):

   ```bash
   cd C:\Users\yan06\Desktop\orbicode
   composer create-project laravel/laravel tarefas-commits
   cd tarefas-commits
   ```

2. Instalar dependências necessárias:

   ```bash
   composer require guzzlehttp/guzzle
   composer require barryvdh/laravel-dompdf
   ```

3. Configurar o provider do DomPDF (se o Laravel não registrar automaticamente):

   - Abra `config/app.php` e verifique se contém:

     ```php
     'providers' => [
         // ...
         Barryvdh\DomPDF\ServiceProvider::class,
     ],

     'aliases' => [
         // ...
         'PDF' => Barryvdh\DomPDF\Facade\Pdf::class,
     ],
     ```

4. Configurar o token do GitHub no `.env`:

   - No diretório `tarefas-commits`, copie o `.env.example` para `.env` (se ainda não tiver feito):

     ```bash
     cp .env.example .env
     php artisan key:generate
     ```

   - Edite o arquivo `.env` e adicione/ajuste:

     ```env
     GITHUB_TOKEN=SEU_TOKEN_PESSOAL_DO_GITHUB
     GITHUB_API_BASE=https://api.github.com
     ```

   - **Importante**: o token GitHub precisa ter permissão de leitura em repositórios privados (escopo `repo`).

5. Opcional: adicionar configuração em `config/services.php`:

   ```php
   'github' => [
       'token' => env('GITHUB_TOKEN'),
   ],
   ```

6. Criar o controller de commits:

   - Crie o arquivo `app/Http/Controllers/CommitController.php` com o conteúdo abaixo:

   ```php
   <?php

   namespace App\Http\Controllers;

   use Illuminate\Http\Request;
   use Illuminate\Support\Facades\Http;
   use PDF;

   class CommitController extends Controller
   {
       public function list(Request $request)
       {
           $data = $request->validate([
               'repos' => 'required|array',
               'repos.*' => 'string',
               'authorEmail' => 'required|email',
               'startDate' => 'required|date',
               'endDate' => 'required|date',
           ]);

           $token = config('services.github.token', env('GITHUB_TOKEN'));
           $baseUrl = env('GITHUB_API_BASE', 'https://api.github.com');

           $allCommits = [];

           foreach ($data['repos'] as $repo) {
               if (!str_contains($repo, '/')) {
                   continue;
               }

               [$owner, $name] = explode('/', $repo, 2);

               $response = Http::withToken($token)
                   ->get("$baseUrl/repos/$owner/$name/commits", [
                       'author' => $data['authorEmail'],
                       'since'  => $data['startDate'] . 'T00:00:00Z',
                       'until'  => $data['endDate'] . 'T23:59:59Z',
                       'per_page' => 100,
                   ]);

               if (!$response->successful()) {
                   continue;
               }

               foreach ($response->json() as $commit) {
                   $allCommits[] = [
                       'repo' => $repo,
                       'date' => $commit['commit']['author']['date'] ?? null,
                       'message' => $commit['commit']['message'] ?? '',
                       'url' => $commit['html_url'] ?? null,
                       'hours' => 8,
                       'observations' => '',
                   ];
               }
           }

           usort($allCommits, fn ($a, $b) => strcmp($a['date'], $b['date']));

           return response()->json($allCommits);
       }

       public function reportPdf(Request $request)
       {
           $data = $request->validate([
               'startDate' => 'required|date',
               'endDate' => 'required|date',
               'authorEmail' => 'required|email',
               'rows' => 'required|array',
               'rows.*.date' => 'nullable|string',
               'rows.*.message' => 'nullable|string',
               'rows.*.hours' => 'required|numeric',
               'rows.*.observations' => 'nullable|string',
               'rows.*.repo' => 'nullable|string',
               'rows.*.url' => 'nullable|string',
           ]);

           $pdf = PDF::loadView('reports.commits', $data);

           $fileName = 'relatorio_' . $data['startDate'] . '_a_' . $data['endDate'] . '.pdf';

           return $pdf->download($fileName);
       }
   }
   ```

7. Registrar as rotas da API:

   - Em `routes/api.php`, adicione:

   ```php
   use Illuminate\Support\Facades\Route;
   use App\Http\Controllers\CommitController;

   Route::post('/commits', [CommitController::class, 'list']);
   Route::post('/commits/report-pdf', [CommitController::class, 'reportPdf']);
   ```

8. Criar a view Blade para o PDF:

   - Crie o diretório `resources/views/reports` (se não existir).
   - Crie o arquivo `resources/views/reports/commits.blade.php` com:

   ```php
   <!DOCTYPE html>
   <html lang="pt-BR">
   <head>
       <meta charset="UTF-8">
       <title>Relatório de Commits</title>
       <style>
           body { font-family: DejaVu Sans, sans-serif; font-size: 12px; }
           h1, h2 { text-align: center; }
           table { width: 100%; border-collapse: collapse; margin-top: 16px; }
           th, td { border: 1px solid #333; padding: 4px; vertical-align: top; }
           th { background: #eee; }
       </style>
   </head>
   <body>
       <h1>Relatório de Tarefas</h1>
       <h2>Período: {{ $startDate }} a {{ $endDate }}</h2>
       <p>Autor (email): {{ $authorEmail }}</p>

       <table>
           <thead>
           <tr>
               <th>Data</th>
               <th>Repositório</th>
               <th>Tarefa / Atividade</th>
               <th>Horas</th>
               <th>Observações</th>
           </tr>
           </thead>
           <tbody>
           @foreach($rows as $row)
               <tr>
                   <td>{{ $row['date'] }}</td>
                   <td>{{ $row['repo'] }}</td>
                   <td>
                       {{ $row['message'] }}
                       @if(!empty($row['url']))
                           <br><small>{{ $row['url'] }}</small>
                       @endif
                   </td>
                   <td>{{ $row['hours'] }}</td>
                   <td>{{ $row['observations'] ?? '' }}</td>
               </tr>
           @endforeach
           </tbody>
       </table>
   </body>
   </html>
   ```

9. Subir o backend:

   ```bash
   php artisan serve
   ```

   Por padrão ficará em `http://localhost:8000`.

---

### 3. Criar o frontend React (Vite)

1. No terminal, em uma pasta onde quer o frontend (pode ser `C:\Users\yan06\Desktop\orbicode`):

   ```bash
   npm create vite@latest tarefas-frontend -- --template react-ts
   cd tarefas-frontend
   npm install axios
   npm install
   ```

2. Criar um arquivo de configuração simples para a URL da API:

   - Crie `src/config.ts` com:

   ```ts
   export const API_BASE_URL = 'http://localhost:8000/api';
   ```

3. Substituir o conteúdo de `src/App.tsx` pelo código abaixo:

   ```tsx
   import React, { useState } from 'react';
   import axios from 'axios';
   import { API_BASE_URL } from './config';

   type CommitRow = {
     repo: string;
     date: string;
     message: string;
     url?: string;
     hours: number;
     observations: string;
   };

   type PeriodType = 'weekly' | 'fortnightly';

   const App: React.FC = () => {
     const [reposText, setReposText] = useState('');
     const [authorEmail, setAuthorEmail] = useState('');
     const [startDate, setStartDate] = useState('');
     const [periodType, setPeriodType] = useState<PeriodType>('weekly');
     const [rows, setRows] = useState<CommitRow[]>([]);
     const [loading, setLoading] = useState(false);

     const calcEndDate = (start: string, type: PeriodType): string => {
       const d = new Date(start);
       if (type === 'weekly') {
         d.setDate(d.getDate() + 6);
       } else {
         d.setDate(d.getDate() + 14);
       }
       return d.toISOString().substring(0, 10);
     };

     const handleLoadCommits = async () => {
       if (!startDate || !authorEmail || !reposText.trim()) return;

       const endDate = calcEndDate(startDate, periodType);
       const repos = reposText
         .split('\n')
         .map(r => r.trim())
         .filter(Boolean);

       setLoading(true);
       try {
         const res = await axios.post<CommitRow[]>(`${API_BASE_URL}/commits`, {
           repos,
           authorEmail,
           startDate,
           endDate,
         });
         const data = res.data.map(row => ({
           ...row,
           observations: row.observations ?? '',
         }));
         setRows(data);
       } catch (e) {
         console.error(e);
         alert('Erro ao buscar commits. Confira backend e token GitHub.');
       } finally {
         setLoading(false);
       }
     };

     const handleObservationChange = (index: number, value: string) => {
       setRows(prev =>
         prev.map((row, i) =>
           i === index ? { ...row, observations: value } : row
         )
       );
     };

     const handleGeneratePdf = async () => {
       if (!rows.length) return;
       const endDate = calcEndDate(startDate, periodType);

       try {
         const res = await axios.post(
           `${API_BASE_URL}/commits/report-pdf`,
           {
             startDate,
             endDate,
             authorEmail,
             rows,
           },
           { responseType: 'blob' }
         );

         const blob = new Blob([res.data], { type: 'application/pdf' });
         const url = window.URL.createObjectURL(blob);
         const a = document.createElement('a');
         a.href = url;
         a.download = `relatorio_${startDate}_a_${endDate}.pdf`;
         a.click();
         window.URL.revokeObjectURL(url);
       } catch (e) {
         console.error(e);
         alert('Erro ao gerar PDF.');
       }
     };

     return (
       <div style={{ maxWidth: 1000, margin: '0 auto', padding: 24, fontFamily: 'sans-serif' }}>
         <h2>Organizador de Tarefas por Commits</h2>

         <div style={{ marginBottom: 16 }}>
           <label>
             Repositórios (um por linha: owner/repo)
             <br />
             <textarea
               rows={4}
               style={{ width: '100%' }}
               value={reposText}
               onChange={e => setReposText(e.target.value)}
             />
           </label>
         </div>

         <div style={{ marginBottom: 16 }}>
           <label>
             Email do autor (commits)
             <br />
             <input
               type="email"
               value={authorEmail}
               onChange={e => setAuthorEmail(e.target.value)}
             />
           </label>
         </div>

         <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
           <label>
             Data inicial
             <br />
             <input
               type="date"
               value={startDate}
               onChange={e => setStartDate(e.target.value)}
             />
           </label>

           <label>
             Período
             <br />
             <select
               value={periodType}
               onChange={e => setPeriodType(e.target.value as PeriodType)}
             >
               <option value="weekly">Semanal (7 dias)</option>
               <option value="fortnightly">Quinzenal (15 dias)</option>
             </select>
           </label>
         </div>

         <button onClick={handleLoadCommits} disabled={loading}>
           {loading ? 'Carregando...' : 'Carregar commits'}
         </button>

         {rows.length > 0 && (
           <>
             <h3 style={{ marginTop: 24 }}>Tabela de tarefas</h3>
             <table style={{ width: '100%', borderCollapse: 'collapse' }}>
               <thead>
                 <tr>
                   <th style={{ border: '1px solid #ccc', padding: 4 }}>Data</th>
                   <th style={{ border: '1px solid #ccc', padding: 4 }}>Repositório</th>
                   <th style={{ border: '1px solid #ccc', padding: 4 }}>Tarefa / Atividade</th>
                   <th style={{ border: '1px solid #ccc', padding: 4 }}>Horas</th>
                   <th style={{ border: '1px solid #ccc', padding: 4 }}>Observações</th>
                 </tr>
               </thead>
               <tbody>
                 {rows.map((row, i) => (
                   <tr key={i}>
                     <td style={{ border: '1px solid #ccc', padding: 4 }}>
                       {new Date(row.date).toLocaleDateString('pt-BR')}
                     </td>
                     <td style={{ border: '1px solid #ccc', padding: 4 }}>{row.repo}</td>
                     <td style={{ border: '1px solid #ccc', padding: 4 }}>
                       {row.message}
                       {row.url && (
                         <>
                           <br />
                           <a href={row.url} target="_blank" rel="noreferrer">
                             Ver no GitHub
                           </a>
                         </>
                       )}
                     </td>
                     <td style={{ border: '1px solid #ccc', padding: 4 }}>{row.hours}</td>
                     <td style={{ border: '1px solid #ccc', padding: 4 }}>
                       <textarea
                         rows={2}
                         style={{ width: '100%' }}
                         value={row.observations}
                         onChange={e =>
                           handleObservationChange(i, e.target.value)
                         }
                       />
                     </td>
                   </tr>
                 ))}
               </tbody>
             </table>

             <button style={{ marginTop: 16 }} onClick={handleGeneratePdf}>
               Gerar PDF
             </button>
           </>
         )}
       </div>
     );
   };

   export default App;
   ```

4. Subir o frontend:

   ```bash
   npm run dev
   ```

   O Vite geralmente roda em `http://localhost:5173`.

---

### 4. Como usar o sistema

1. **Certifique-se de que o backend Laravel esteja rodando** em `http://localhost:8000` e que o `.env` tenha o `GITHUB_TOKEN` correto.
2. **Certifique-se de que o frontend React esteja rodando** em `http://localhost:5173`.
3. No navegador, abra `http://localhost:5173`.
4. Preencha:
   - **Repositórios**: um por linha, no formato `owner/nome-repo` (ex: `seu-usuario/minha-api`).
   - **Email do autor**: o email usado nos seus commits (o mesmo configurado no Git).
   - **Data inicial**: data de início da semana/quinzena.
   - **Período**: semanal (7 dias) ou quinzenal (15 dias).
5. Clique em **“Carregar commits”** para ver a tabela.
6. Preencha as **observações** que quiser em cada linha.
7. Clique em **“Gerar PDF”** para baixar o relatório.

Se quiser, me avise em qual etapa você travar (instalação do Laravel, token do GitHub, erro de API, etc.) que eu te ajudo a ajustar.

