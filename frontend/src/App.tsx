import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

const STORAGE_TOKEN_KEY = 'demandas_github_token';
const STORAGE_REMEMBER_KEY = 'demandas_remember_settings';
const STORAGE_REPOS_KEY = 'demandas_repos';
const STORAGE_AUTHOR_KEY = 'demandas_author_email';
const STORAGE_START_KEY = 'demandas_start_date';
const STORAGE_END_KEY = 'demandas_end_date';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  (window.location.hostname === 'localhost'
    ? 'http://localhost:8000/api'
    : 'https://otsapi.orbicode.com.br/api');

type CommitRow = {
  repo: string;
  date: string;
  message: string;
  url?: string;
  hours: number;
  observations: string;
};

type RepoEntry = {
  repo: string;
  branch: string;
};

const createRepoEntry = (): RepoEntry => ({ repo: '', branch: '' });

const getRepoColor = (repo: string): string => {
  const text = (repo || 'atividade-manual').toLowerCase();
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 70% 45%)`;
};

const getRepoDisplayName = (repo: string): string => {
  const value = (repo || '').trim();
  if (!value) return 'Atividade manual';
  if (value.includes('/')) {
    const [, name] = value.split('/', 2);
    return name.trim() || value;
  }
  return value;
};

const App: React.FC = () => {
  const [githubToken, setGithubToken] = useState('');
  const [repoEntries, setRepoEntries] = useState<RepoEntry[]>([createRepoEntry()]);
  const [authorEmail, setAuthorEmail] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rows, setRows] = useState<CommitRow[]>([]);
  const [manualDate, setManualDate] = useState('');
  const [manualMessage, setManualMessage] = useState('');
  const [manualHours, setManualHours] = useState('8');
  const [manualObservations, setManualObservations] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'empty' | null; text: string }>({ type: null, text: '' });
  const [repoErrors, setRepoErrors] = useState<{ repo: string; status: number; message: string }[]>([]);
  const [rememberSettings, setRememberSettings] = useState(false);

  useEffect(() => {
    const remember = localStorage.getItem(STORAGE_REMEMBER_KEY) === '1';
    setRememberSettings(remember);
    if (remember) {
      const savedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
      const savedRepos = localStorage.getItem(STORAGE_REPOS_KEY);
      const savedAuthor = localStorage.getItem(STORAGE_AUTHOR_KEY);
      const savedStart = localStorage.getItem(STORAGE_START_KEY);
      const savedEnd = localStorage.getItem(STORAGE_END_KEY);
      if (savedToken) setGithubToken(savedToken);
      if (savedRepos) {
        try {
          const parsed = JSON.parse(savedRepos) as RepoEntry[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRepoEntries(
              parsed.map((item) => ({
                repo: String(item?.repo ?? ''),
                branch: String(item?.branch ?? ''),
              })),
            );
          }
        } catch {
          // Compatibilidade com formato antigo (textarea por linhas)
          const parsedLegacy = savedRepos
            .split('\n')
            .map((repo) => repo.trim())
            .filter(Boolean)
            .map((repo) => ({ repo, branch: '' }));
          if (parsedLegacy.length > 0) {
            setRepoEntries(parsedLegacy);
          }
        }
      }
      if (savedAuthor) setAuthorEmail(savedAuthor);
      if (savedStart) setStartDate(savedStart);
      if (savedEnd) setEndDate(savedEnd);
    }
  }, []);

  const persistIfNeeded = (updates?: {
    token?: string;
    repos?: RepoEntry[];
    author?: string;
    start?: string;
    end?: string;
  }) => {
    if (!rememberSettings) {
      return;
    }
    if (updates?.token !== undefined) {
      if (updates.token) localStorage.setItem(STORAGE_TOKEN_KEY, updates.token);
      else localStorage.removeItem(STORAGE_TOKEN_KEY);
    }
    if (updates?.repos !== undefined) {
      localStorage.setItem(STORAGE_REPOS_KEY, JSON.stringify(updates.repos));
    }
    if (updates?.author !== undefined) {
      localStorage.setItem(STORAGE_AUTHOR_KEY, updates.author);
    }
    if (updates?.start !== undefined) {
      localStorage.setItem(STORAGE_START_KEY, updates.start);
    }
    if (updates?.end !== undefined) {
      localStorage.setItem(STORAGE_END_KEY, updates.end);
    }
  };

  const saveToken = (value: string) => {
    setGithubToken(value);
    persistIfNeeded({ token: value });
  };

  const updateRepoEntry = (index: number, field: keyof RepoEntry, value: string) => {
    setRepoEntries((prev) => {
      const next = prev.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry));
      persistIfNeeded({ repos: next });
      return next;
    });
  };

  const addRepoEntry = () => {
    setRepoEntries((prev) => {
      const next = [...prev, createRepoEntry()];
      persistIfNeeded({ repos: next });
      return next;
    });
  };

  const removeRepoEntry = (index: number) => {
    setRepoEntries((prev) => {
      const next = prev.filter((_, i) => i !== index);
      const safeNext = next.length > 0 ? next : [createRepoEntry()];
      persistIfNeeded({ repos: safeNext });
      return safeNext;
    });
  };

  const handleLoadCommits = async () => {
    if (!startDate || !endDate || !authorEmail) {
      alert('Preencha repositórios, email do autor, data inicial e data final.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      alert('A data final deve ser igual ou posterior à data inicial.');
      return;
    }
    if (!githubToken.trim()) {
      alert('Configure o Token do GitHub em Configurações.');
      return;
    }

    const repos = repoEntries
      .map((entry) => ({
        repo: entry.repo.trim(),
        branch: entry.branch.trim() || undefined,
      }))
      .filter((entry) => entry.repo !== '');

    if (repos.length === 0) {
      alert('Adicione ao menos um repositório.');
      return;
    }

    setLoading(true);
    setMessage({ type: null, text: '' });
    setRepoErrors([]);
    try {
      const res = await axios.post<{ commits: CommitRow[]; errors?: { repo: string; status: number; message: string }[] }>(
        `${API_BASE_URL}/commits`,
        {
          repos,
          authorEmail,
          startDate,
          endDate,
          githubToken: githubToken.trim(),
        },
      );
      const payload = res.data;
      const data = Array.isArray(payload)
        ? payload
        : (payload?.commits ?? []);
      const errors = Array.isArray(payload?.errors) ? payload.errors : [];
      const mapped = data.map((row: CommitRow) => ({
        ...row,
        observations: row.observations ?? '',
      }));
      setRows(mapped);
      setRepoErrors(errors);
      if (mapped.length === 0) {
        setMessage({
          type: 'empty',
          text: errors.length > 0
            ? `Nenhum commit carregado. Alguns repositórios falharam: ${errors.map((e) => e.repo).join(', ')}. Confira o token e o acesso.`
            : 'Nenhum commit seu encontrado nesse período. Confira: (1) o email é o que aparece nos commits, (2) data inicial e final cobrem o período desejado, (3) o token tem acesso aos repositórios.',
        });
      } else if (errors.length > 0) {
        setMessage({ type: null, text: '' });
      }
    } catch (e: unknown) {
      if (axios.isAxiosError(e)) {
        if (e.response?.status === 422) {
          setMessage({ type: 'error', text: e.response?.data?.message ?? 'Token do GitHub não configurado.' });
          return;
        }
        if (e.response?.data?.message) {
          const msg = e.response.data.message;
          setMessage({ type: 'error', text: typeof msg === 'string' ? msg : JSON.stringify(msg) });
          return;
        }
        if (e.code === 'ERR_NETWORK' || !e.response) {
          setMessage({ type: 'error', text: 'Não foi possível conectar ao servidor. Confira se o backend está rodando (php artisan serve).' });
          return;
        }
      }
      setMessage({ type: 'error', text: 'Erro ao buscar commits. Abra o console (F12) para mais detalhes.' });
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleObservationChange = (index: number, value: string) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, observations: value } : row)),
    );
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddManualTask = () => {
    const date = manualDate.trim();
    const message = manualMessage.trim();
    const hours = Number(manualHours);
    const observations = manualObservations.trim();

    if (!date || !message) {
      alert('Preencha a data e a descrição da atividade manual.');
      return;
    }

    if (!Number.isFinite(hours) || hours <= 0) {
      alert('Informe uma quantidade de horas válida para a atividade manual.');
      return;
    }

    const newRow: CommitRow = {
      repo: 'Atividade manual',
      date,
      message,
      hours,
      observations,
      url: undefined,
    };

    setRows((prev) => {
      const next = [...prev, newRow];
      next.sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));
      return next;
    });

    setManualDate('');
    setManualMessage('');
    setManualHours('8');
    setManualObservations('');
  };

  const handleGeneratePdf = async () => {
    if (!rows.length || !endDate) return;
    try {
      const res = await axios.post(
        `${API_BASE_URL}/commits/report-pdf`,
        {
          startDate,
          endDate,
          authorEmail,
          rows,
          githubToken: githubToken.trim() || undefined,
        },
        { responseType: 'blob' },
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
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">Organizador de Tarefas</h1>
        <p className="app-subtitle">Relatório semanal e quinzenal a partir dos seus commits no GitHub</p>
      </header>

      {/* Credenciais / Configurações */}
      <section className="card">
        <div className="card-header-row">
          <h2 className="card-title">Configurações · Acesso ao GitHub</h2>
          <div className="remember-toggle">
            <span className="config-hint">Salvar configurações</span>
            <label className="switch">
              <input
                id="remember-settings"
                type="checkbox"
                checked={rememberSettings}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberSettings(checked);
                  if (checked) {
                    localStorage.setItem(STORAGE_REMEMBER_KEY, '1');
                    persistIfNeeded({
                      token: githubToken,
                      repos: repoEntries,
                      author: authorEmail,
                      start: startDate,
                      end: endDate,
                    });
                  } else {
                    localStorage.removeItem(STORAGE_REMEMBER_KEY);
                    localStorage.removeItem(STORAGE_TOKEN_KEY);
                    localStorage.removeItem(STORAGE_REPOS_KEY);
                    localStorage.removeItem(STORAGE_AUTHOR_KEY);
                    localStorage.removeItem(STORAGE_START_KEY);
                    localStorage.removeItem(STORAGE_END_KEY);
                  }
                }}
              />
              <span className="slider" />
            </label>
          </div>
        </div>
        <div className="config-row">
          <div className="config-field" style={{ maxWidth: 420 }}>
            <label htmlFor="github-token">Token pessoal do GitHub (Personal Access Token)</label>
            <input
              id="github-token"
              type="password"
              className="input"
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
              value={githubToken}
              onChange={(e) => saveToken(e.target.value)}
              autoComplete="off"
            />
            <p className="config-hint">
              Crie em GitHub → Settings → Developer settings → Personal access tokens.
              Escopo necessário: <code>repo</code> (repositórios privados). O token fica salvo apenas neste navegador.
            </p>
          </div>
        </div>
      </section>

      {/* Filtros e repositórios */}
      <section className="card">
        <h2 className="card-title">Repositórios e período</h2>
        <div className="config-field" style={{ marginBottom: '1rem' }}>
          <label>Repositórios e branch por repositório</label>
          {repoEntries.map((entry, index) => (
            <div key={index} style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr auto', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <input
                className="input"
                placeholder="usuario/repo-a"
                value={entry.repo}
                onChange={(e) => updateRepoEntry(index, 'repo', e.target.value)}
              />
              <input
                className="input"
                placeholder="branch (opcional)"
                value={entry.branch}
                onChange={(e) => updateRepoEntry(index, 'branch', e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => removeRepoEntry(index)}
                disabled={repoEntries.length === 1}
                title="Remover repositório"
              >
                Remover
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={addRepoEntry}>
            + Adicionar repositório
          </button>
          <p className="config-hint" style={{ marginTop: 8 }}>
            Exemplo: `repo-a` na `main` e `repo-b` na `feature/xpto` no mesmo relatório.
          </p>
        </div>
        <div className="config-field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="author-email">Email do autor dos commits</label>
          <input
            id="author-email"
            type="email"
            className="input"
            placeholder="seu@email.com ou xxx@users.noreply.github.com"
            value={authorEmail}
            onChange={(e) => {
              setAuthorEmail(e.target.value);
              persistIfNeeded({ author: e.target.value });
            }}
          />
          <p className="config-hint" style={{ marginTop: 4 }}>
            Use o <strong>mesmo email que aparece nos commits</strong> (não precisa ser o dono do repositório). No GitHub, abra um commit seu e confira o autor.
          </p>
        </div>
        <div className="filter-row">
          <div className="field-group">
            <label htmlFor="start-date">Data inicial</label>
            <input
              id="start-date"
              type="date"
              className="input"
              value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              persistIfNeeded({ start: e.target.value });
            }}
            />
          </div>
          <div className="field-group">
            <label htmlFor="end-date">Data final</label>
            <input
              id="end-date"
              type="date"
              className="input"
              value={endDate}
              min={startDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              persistIfNeeded({ end: e.target.value });
            }}
            />
          </div>
          <div className="field-group">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleLoadCommits}
              disabled={loading}
            >
              {loading ? 'Carregando...' : 'Carregar commits'}
            </button>
          </div>
        </div>
        {message.type && (
          <div
            className={`message-box ${message.type === 'error' ? 'message-error' : 'message-empty'}`}
            role="alert"
          >
            {message.text}
          </div>
        )}
        {repoErrors.length > 0 && (
          <div className="message-box message-error" style={{ marginTop: message.type ? 8 : 0 }}>
            <strong>Erros por repositório:</strong>
            <ul style={{ margin: '0.5rem 0 0 1rem', padding: 0 }}>
              {repoErrors.map((e, i) => (
                <li key={i}>
                  <code>{e.repo}</code>: {e.message} (HTTP {e.status})
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Atividade manual (sem commit)</h2>
        <div className="filter-row" style={{ gridTemplateColumns: '1fr 2fr 120px auto' }}>
          <div className="field-group">
            <label htmlFor="manual-date">Data</label>
            <input
              id="manual-date"
              type="date"
              className="input"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="manual-message">Descrição</label>
            <input
              id="manual-message"
              type="text"
              className="input"
              placeholder="Ex.: Testes manuais do sistema X"
              value={manualMessage}
              onChange={(e) => setManualMessage(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="manual-hours">Horas</label>
            <input
              id="manual-hours"
              type="number"
              min={0.5}
              step={0.5}
              className="input"
              value={manualHours}
              onChange={(e) => setManualHours(e.target.value)}
            />
          </div>
          <div className="field-group">
            <button type="button" className="btn btn-secondary" onClick={handleAddManualTask}>
              Adicionar
            </button>
          </div>
        </div>
        <div className="config-field" style={{ marginTop: '0.75rem' }}>
          <label htmlFor="manual-observations">Observações (opcional)</label>
          <textarea
            id="manual-observations"
            className="textarea"
            rows={2}
            placeholder="Detalhes extras da atividade"
            value={manualObservations}
            onChange={(e) => setManualObservations(e.target.value)}
          />
        </div>
      </section>

      {/* Tabela e PDF */}
      {rows.length > 0 && (
        <section className="card">
          <h2 className="section-title">Tabela de tarefas</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Repositório</th>
                  <th>Tarefa / Atividade</th>
                  <th>Horas</th>
                  <th>Observações</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    <td className="cell-date">
                      {row.date ? new Date(row.date).toLocaleDateString('pt-BR') : '—'}
                    </td>
                    <td className="cell-repo">
                      <span className="repo-badge" style={{ borderColor: getRepoColor(row.repo), color: getRepoColor(row.repo) }}>
                        {getRepoDisplayName(row.repo)}
                      </span>
                    </td>
                    <td className="cell-message" style={{ borderLeft: `4px solid ${getRepoColor(row.repo)}` }}>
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
                    <td className="cell-hours">{row.hours}h</td>
                    <td className="cell-observations">
                      <textarea
                        className="textarea"
                        rows={2}
                        value={row.observations}
                        onChange={(e) => handleObservationChange(i, e.target.value)}
                        placeholder="Observações..."
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleRemoveRow(i)}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={handleGeneratePdf}>
              Gerar relatório PDF
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

export default App;
