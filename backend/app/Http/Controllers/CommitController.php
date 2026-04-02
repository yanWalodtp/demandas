<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Carbon\Carbon;

class CommitController extends Controller
{
    public function list(Request $request)
    {
        $data = $request->validate([
            'repos' => 'required|array',
            'repos.*' => 'required',
            'authorEmail' => 'required|email',
            'startDate' => 'required|date',
            'endDate' => 'required|date',
            'branch' => 'nullable|string',
            'githubToken' => 'nullable|string',
        ]);

        $token = $request->input('githubToken')
            ?: config('services.github.token', env('GITHUB_TOKEN'));

        if (empty($token)) {
            return response()->json([
                'message' => 'Token do GitHub não configurado. Defina em Configurações ou no .env do backend.',
            ], 422);
        }

        $baseUrl = env('GITHUB_API_BASE', 'https://api.github.com');

        $allCommits = [];
        $repoErrors = [];
        $authorEmailNormalized = strtolower(trim($data['authorEmail']));
        $since = $data['startDate'] . 'T00:00:00Z';
        $until = $data['endDate'] . 'T23:59:59Z';
        $branch = isset($data['branch']) ? trim((string) $data['branch']) : '';
        // Aceita "refs/heads/main" ou apenas "main"
        if ($branch !== '' && str_starts_with($branch, 'refs/heads/')) {
            $branch = substr($branch, strlen('refs/heads/'));
        }
        $branch = $branch === '' ? null : $branch;

        foreach ($data['repos'] as $repoInput) {
            $repo = '';
            $repoBranch = $branch;

            if (is_array($repoInput)) {
                $repo = trim((string) ($repoInput['repo'] ?? ''));
                $repoBranch = isset($repoInput['branch']) ? trim((string) $repoInput['branch']) : $branch;
            } else {
                $repo = trim((string) $repoInput);
            }

            if ($repoBranch !== '' && str_starts_with($repoBranch, 'refs/heads/')) {
                $repoBranch = substr($repoBranch, strlen('refs/heads/'));
            }
            $repoBranch = $repoBranch === '' ? null : $repoBranch;

            if (!str_contains($repo, '/')) {
                continue;
            }

            [$owner, $name] = explode('/', $repo, 2);
            $owner = trim($owner);
            $name = trim($name);
            $page = 1;
            $perPage = 100;

            do {
                $params = [
                    'since' => $since,
                    'until' => $until,
                    'per_page' => $perPage,
                    'page' => $page,
                ];

                if (!empty($repoBranch)) {
                    // Filtra commits por branch/tag (GitHub REST API)
                    $params['sha'] = $repoBranch;
                }

                $response = Http::withToken($token)
                    ->get("$baseUrl/repos/{$owner}/{$name}/commits", $params);

                if (!$response->successful()) {
                    $repoErrors[] = [
                        'repo' => $repo,
                        'status' => $response->status(),
                        'message' => $response->json()['message'] ?? $response->body() ?: 'Erro ao acessar o repositório.',
                    ];
                    break;
                }

                $pageCommits = $response->json();
                if (!is_array($pageCommits) || count($pageCommits) === 0) {
                    break;
                }

                foreach ($pageCommits as $commit) {
                    $commitAuthorEmail = isset($commit['commit']['author']['email'])
                        ? strtolower(trim($commit['commit']['author']['email']))
                        : '';
                    if ($commitAuthorEmail !== $authorEmailNormalized) {
                        continue;
                    }
                    $allCommits[] = [
                        'repo' => $repo,
                        'date' => $commit['commit']['author']['date'] ?? null,
                        'message' => $commit['commit']['message'] ?? '',
                        'url' => $commit['html_url'] ?? null,
                        'hours' => 8,
                        'observations' => '',
                    ];
                }

                $page++;
            } while (count($pageCommits) === $perPage);
        }

        usort($allCommits, fn ($a, $b) => strcmp($a['date'] ?? '', $b['date'] ?? ''));

        return response()->json([
            'commits' => $allCommits,
            'errors' => $repoErrors,
        ]);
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
            'githubToken' => 'nullable|string',
        ]);

        // Mantém os dados originais para processamento do PDF
        $originalRows = $data['rows'];
        $grouped = [];
        $progressItems = [];

        foreach ($originalRows as $row) {
            $message = trim((string) ($row['message'] ?? ''));
            $dateRaw = (string) ($row['date'] ?? '');
            $repoLabel = trim((string) ($row['repo'] ?? ''));
            $observations = trim((string) ($row['observations'] ?? ''));

            if ($message === '' || $dateRaw === '') {
                continue;
            }

            // Ignora commits de merge para manter o relatório objetivo
            if (preg_match('/^Merge/i', $message)) {
                continue;
            }

            $timestamp = strtotime($dateRaw);
            if ($timestamp === false) {
                continue;
            }

            $groupKey = date('Y-m-d', $timestamp);
            $displayDate = date('d/m/Y', $timestamp);

            // Exibe somente o nome do repositório (trecho após a barra)
            if ($repoLabel !== '' && str_contains($repoLabel, '/')) {
                [, $repoLabel] = explode('/', $repoLabel, 2);
                $repoLabel = trim($repoLabel);
            }
            $repoLabel = $repoLabel !== '' ? $repoLabel : 'Atividade manual';
            $progressItems[] = $message;

            if (!isset($grouped[$groupKey])) {
                $grouped[$groupKey] = [
                    'date' => $displayDate,
                    'tasks' => [],
                    // Regra fixa do relatório: 8 horas por dia
                    'hours' => 8,
                    'observations' => [],
                ];
            }

            $grouped[$groupKey]['tasks'][] = '[' . $repoLabel . '] ' . $message;
            if ($observations !== '') {
                $grouped[$groupKey]['observations'][] = $observations;
            }
        }

        ksort($grouped);

        $finalRows = [];
        foreach ($grouped as $info) {
            $finalRows[] = [
                'date' => $info['date'],
                'message' => implode("\n", $info['tasks']),
                'hours' => $info['hours'],
                'observations' => implode(' | ', array_values(array_unique($info['observations']))),
            ];
        }

        $totalHours = array_sum(array_column($finalRows, 'hours'));

        $data['rows'] = $finalRows;
        $data['totalHours'] = $totalHours;
        $data['progressItems'] = $progressItems;

        // Formata intervalo da semana em padrão brasileiro
        $data['startDateBr'] = Carbon::parse($data['startDate'])->format('d/m/Y');
        $data['endDateBr'] = Carbon::parse($data['endDate'])->format('d/m/Y');

        // Extrai o(s) nome(s) de repositório a partir das linhas originais,
        // mantendo apenas o trecho após a barra (sem o dono/organização)
        $repoNames = [];
        foreach ($originalRows as $row) {
            if (!empty($row['repo'])) {
                $fullRepo = trim((string) $row['repo']);
                if (str_contains($fullRepo, '/')) {
                    [, $nameOnly] = explode('/', $fullRepo, 2);
                    $repoNames[] = trim($nameOnly);
                } else {
                    $repoNames[] = $fullRepo;
                }
            }
        }
        $repoNames = array_values(array_unique(array_filter($repoNames)));
        $data['projectName'] = implode(', ', $repoNames);

        /** @var \Barryvdh\DomPDF\PDF $pdf */
        $pdf = app('dompdf.wrapper')->loadView('reports.commits', $data);

        $fileName = 'relatorio_' . $data['startDate'] . '_a_' . $data['endDate'] . '.pdf';

        return $pdf->download($fileName);
    }
}
