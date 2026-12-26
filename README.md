# 🔭 Observatório do Zelo

Bot de Discord modular e **Painel Web** completo em **Português do Brasil**, construído com `discord.js v14`, `Express` e `SQLite` (modo WAL).

## Principais Recursos

- **43 Comandos Slash (`/`)**, **50 Componentes Interativos**, **14 Eventos Automáticos** e **12 Emojis Exclusivos** do Zelo sincronizados automaticamente com o Discord.
- **Segurança & Defesa Completa:**
  - **Escudo Anti-Nuke** (detecta exclusão em massa de canais/cargos e banimentos via Audit Log e remove cargos do invasor).
  - **Anti-Raid** com opção de **Auto-Bloqueio Geral** + **Botão de Emergência** no Painel Web.
  - **Anti-Golpe & Phishing**, **Anti-Fake** (idade mínima da conta), **Anti-Bot**, **Anti-Convites (`discord.gg`)**, **Anti-CAPS LOCK**, **Anti-Flood**, **Filtro de Palavras** e **Detector de Ghost Ping**.
  - **Whitelist** de canais/cargos ignorados no AutoMod e no XP + **Escalonamento Automático de Avisos**.
- **Website & Painel Web (Observatório do Zelo):**
  - Tela inicial com **telemetria em tempo real via SSE** (`/api/public/live`), simulador interativo e estúdio `/monstro`.
  - **Lobby de Seleção de Servidores** com atualização em 1 clique sem relogar.
  - **Estúdio de Cargos** (presets, criar/editar/clonar/excluir + Raio-X de segurança), **Estrutura de Canais & Controle de Chat** (trancar/destrancar, modo lento, limpar 15 msgs, modelos prontos), **Gestão de Membros & Banidos**, **Boas-Vindas/Despedida/DM + Cartão PNG**, **Auto-Cargos por Botão**, **Verificação**, **Chamados**, **Sorteios com Reroll**, **Enquetes**, **Alertas do YouTube (RSS)**, **Loja**, **Backup & Restauração `.json`**.
- **Privacidade & Conformidade Legal (Brasil):**
  - Alinhado à **LGPD (Lei nº 13.709/2018)**, **Marco Civil da Internet (Lei nº 12.965/2014)** e **ECA Digital (Lei nº 15.211/2025)**, com comando `/privacidade` (ver, exportar `.json` e excluir dados), páginas `/termos` e `/privacidade`, CSP estrita, proteção CSRF/OAuth `state`, anti-IDOR e rate limiting.

## Como Executar

```bash
# Instalar dependências
npm install

# Registrar comandos slash no Discord
node src/deploy-commands.js

# Iniciar o Bot
node src/index.js

# Iniciar o Site e Painel Web (http://localhost:3000)
node web/server.js

# Executar testes automatizados
node --test tests/bot.test.js
```

Configure suas credenciais em `.env` seguindo o modelo de `.env.example` (`DISCORD_TOKEN`, `CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `WEB_URL`, `SESSION_SECRET`).
