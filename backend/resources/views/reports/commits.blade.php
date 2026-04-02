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
        .repo-chip { display: inline-block; padding: 1px 6px; border-radius: 10px; color: #fff; font-size: 10px; }
    </style>
</head>
<body>
    <h1>Relatório de Tarefas</h1>
    <p><strong>Colaborador:</strong> {{ $authorEmail }}</p>
    <p><strong>Semana:</strong> {{ $startDateBr ?? $startDate }} a {{ $endDateBr ?? $endDate }}</p>
    @if(!empty($projectName ?? ''))
        <p><strong>Projeto:</strong> {{ $projectName }}</p>
    @endif
    <p><strong>Horas trabalhadas:</strong> {{ $totalHours ?? 0 }}</p>

    <table>
        <thead>
        <tr>
            <th>Data</th>
            <th>Tarefa / Atividade</th>
            <th>Horas</th>
            <th>Observações</th>
        </tr>
        </thead>
        <tbody>
        @foreach($rows as $row)
            <tr>
                <td>{{ $row['date'] }}</td>
                <td>
                    @php
                        $lines = preg_split('/\r\n|\r|\n/', (string) ($row['message'] ?? '')) ?: [];
                    @endphp
                    @foreach($lines as $line)
                        @php
                            $line = trim((string) $line);
                        @endphp
                        @if($line === '')
                            @continue
                        @endif
                        @php
                            $repo = '';
                            $task = $line;
                            if (preg_match('/^\[(.*?)\]\s*(.*)$/', $line, $m)) {
                                $repo = trim((string) ($m[1] ?? ''));
                                $task = trim((string) ($m[2] ?? ''));
                            }
                            $repoColor = '#' . substr(md5($repo !== '' ? $repo : 'atividade-manual'), 0, 6);
                        @endphp
                        <div style="margin-bottom: 4px;">
                            @if($repo !== '')
                                <span class="repo-chip" style="background: {{ $repoColor }};">{{ $repo }}</span>
                            @endif
                            {{ $task }}
                        </div>
                    @endforeach
                </td>
                <td>{{ $row['hours'] }}</td>
                <td>{{ $row['observations'] ?? '' }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>

    @if(!empty($progressItems ?? []))
        <h2>Sumário do Progresso</h2>
        <ul>
            @foreach($progressItems as $item)
                <li>{{ $item }}</li>
            @endforeach
        </ul>
    @endif
</body>
</html>

