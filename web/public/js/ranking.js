(() => {
  let payload = null;
  let activeTab = 'levels';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function medal(idx) {
    if (idx === 0) return '🥇 #1';
    if (idx === 1) return '🥈 #2';
    if (idx === 2) return '🥉 #3';
    return `#${idx + 1}`;
  }

  function renderPodium(items, mode) {
    const pod = document.getElementById('rank-podium');
    if (!pod) return;
    const top3 = (items || []).slice(0, 3);
    if (!top3.length) {
      pod.innerHTML = '';
      return;
    }
    const medals = ['🥇 1º Lugar', '🥈 2º Lugar', '🥉 3º Lugar'];
    pod.innerHTML = top3
      .map((item, idx) => {
        const name = mode === 'pets' ? `🥚 ${item.name}` : item.user?.username || 'Viajante';
        const avatar = mode === 'pets' ? '/assets/observatorio-do-zelo-icone.jpg' : item.user?.avatar || '/assets/zelo-icone-moderno.png';
        const stat =
          mode === 'levels'
            ? `Nível ${item.level} • ${Number(item.xp || 0).toLocaleString('pt-BR')} XP`
            : mode === 'rich'
            ? `${Number(item.total || 0).toLocaleString('pt-BR')} moedas`
            : `Nível ${item.level} • ${item.wins || 0} 🏆`;
        return `
        <article class="podium-card podium-pos-${idx + 1}">
          <span class="podium-medal">${medals[idx]}</span>
          <img src="${esc(avatar)}" alt="" />
          <strong>${esc(name)}</strong>
          <span>${esc(stat)}</span>
        </article>`;
      })
      .join('');
  }

  function renderTable() {
    const thead = document.getElementById('rank-thead');
    const tbody = document.getElementById('rank-tbody');
    if (!payload) return;
    const q = (document.getElementById('rank-search')?.value || '').trim().toLowerCase();

    if (activeTab === 'levels') {
      renderPodium(payload.levels, 'levels');
      const rows = (payload.levels || []).filter((r) => !q || (r.user?.username || '').toLowerCase().includes(q));
      thead.innerHTML = '<tr><th>Posição</th><th>Viajante</th><th>Nível</th><th>XP Atual</th></tr>';
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="4">Nenhum viajante encontrado para essa busca.</td></tr>';
        return;
      }
      tbody.innerHTML = rows
        .map(
          (row) => `
        <tr>
          <th>${medal((row.rank || 1) - 1)}</th>
          <td><div class="portal-user-cell"><img src="${esc(row.user.avatar)}" alt="" /><span>${esc(row.user.username)}</span></div></td>
          <td><strong>Nv. ${row.level}</strong></td>
          <td>${Number(row.xp || 0).toLocaleString('pt-BR')} XP</td>
        </tr>`
        )
        .join('');
    } else if (activeTab === 'rich') {
      renderPodium(payload.rich, 'rich');
      const rows = (payload.rich || []).filter((r) => !q || (r.user?.username || '').toLowerCase().includes(q));
      thead.innerHTML = '<tr><th>Posição</th><th>Viajante</th><th>Carteira</th><th>Banco</th><th>Total</th></tr>';
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5">Nenhum viajante encontrado para essa busca.</td></tr>';
        return;
      }
      tbody.innerHTML = rows
        .map(
          (row) => `
        <tr>
          <th>${medal((row.rank || 1) - 1)}</th>
          <td><div class="portal-user-cell"><img src="${esc(row.user.avatar)}" alt="" /><span>${esc(row.user.username)}</span></div></td>
          <td>${Number(row.wallet || 0).toLocaleString('pt-BR')}</td>
          <td>${Number(row.bank || 0).toLocaleString('pt-BR')}</td>
          <td><strong>${Number(row.total || 0).toLocaleString('pt-BR')} 🪙</strong></td>
        </tr>`
        )
        .join('');
    } else {
      renderPodium(payload.pets, 'pets');
      const rows = (payload.pets || []).filter((p) => !q || (p.name || '').toLowerCase().includes(q));
      thead.innerHTML = '<tr><th>Posição</th><th>Monstrinho</th><th>Pelagem</th><th>Nível</th><th>Vitórias</th></tr>';
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5">Nenhum monstrinho encontrado para essa busca.</td></tr>';
        return;
      }
      tbody.innerHTML = rows
        .map(
          (p, idx) => `
        <tr>
          <th>${medal(idx)}</th>
          <td><strong>🥚 ${esc(p.name)}</strong></td>
          <td>${esc(p.color)}</td>
          <td>Nv. ${p.level}</td>
          <td>${p.wins || 0} 🏆</td>
        </tr>`
        )
        .join('');
    }
  }

  async function init() {
    const guildId = window.location.pathname.split('/').filter(Boolean).pop();
    try {
      const res = await fetch(`/api/public/ranking/${encodeURIComponent(guildId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Servidor não encontrado.');
      payload = data;
      document.title = `Ranking — ${data.guild.name} • Observatório do Zelo`;
      document.getElementById('rank-guild-name').textContent = data.guild.name;
      document.getElementById('rank-guild-icon').src = data.guild.iconUrl;
      document.getElementById('rank-guild-desc').textContent =
        data.guild.description ||
        (data.guild.memberCount ? `${data.guild.memberCount} membros no servidor` : 'Classificação oficial ao vivo.');
      renderTable();
    } catch (err) {
      document.getElementById('rank-guild-name').textContent = 'Ranking indisponível';
      document.getElementById('rank-tbody').innerHTML = `<tr><td>${esc(err.message)}</td></tr>`;
    }
  }

  document.querySelectorAll('[data-rank-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.rankTab;
      document.querySelectorAll('[data-rank-tab]').forEach((b) => {
        const on = b.dataset.rankTab === activeTab;
        b.classList.toggle('btn-gold', on);
        b.classList.toggle('btn-line', !on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderTable();
    });
  });

  document.getElementById('copy-rank-link')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('🔗 Link do Ranking copiado!');
    } catch {
      toast(window.location.href);
    }
  });

  document.getElementById('rank-search')?.addEventListener('input', renderTable);

  init();
})();
