(() => {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function loadStatus() {
    const banner = document.getElementById('status-banner');
    const headline = document.getElementById('status-headline');
    const meta = document.getElementById('status-meta');
    const list = document.getElementById('services-list');

    try {
      const res = await fetch('/api/public/status');
      const data = await res.json();
      const ok = data.status === 'operational';
      banner.classList.toggle('degraded', !ok);
      headline.textContent = ok
        ? 'Todos os sistemas estão operacionais'
        : 'Algum serviço apresenta degradação';
      meta.textContent = `Node ${data.nodeVersion} • Uptime ${Math.floor(data.uptimeSeconds / 60)} min • Atualizado às ${new Date().toLocaleTimeString('pt-BR')}`;

      document.getElementById('st-guilds').textContent = data.metrics.guilds;
      document.getElementById('st-cmds').textContent = `${data.metrics.commands} (${data.metrics.commandsBilingual} slash)`;
      document.getElementById('st-pets').textContent = data.metrics.pets;
      document.getElementById('st-mem').textContent = `${data.memoryMb} MB`;

      list.innerHTML = (data.services || [])
        .map(
          (s) => `
        <div class="service-row">
          <div>
            <strong>${esc(s.name)}</strong>
            <div style="font-size:.84rem;opacity:.72;">${esc(s.detail)}</div>
          </div>
          <span class="service-pill ${s.ok ? '' : 'warn'}">${s.ok ? '● Operacional' : '▲ Atenção'}</span>
        </div>`
        )
        .join('');
    } catch {
      banner.classList.add('degraded');
      headline.textContent = 'Não foi possível consultar o status';
      meta.textContent = 'Verifique se o servidor web está ativo.';
    }
  }

  document.getElementById('refresh-status-btn')?.addEventListener('click', loadStatus);
  loadStatus();
  setInterval(loadStatus, 30_000);
})();
