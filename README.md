# 💙 Zelo — O Mascote Guardião do Servidor (100% PT-BR)

> *"De chifrinhos dourados, óculos na testa e lenço com pingente de escudo, **Zelo** é o monstrinho azul que cuida do servidor 24h por dia — amigão na conversa, firme na proteção."*

Bot completo, modular e pronto para produção desenvolvido em **Node.js 20+**, **discord.js v14**, **better-sqlite3** (com Modo WAL) e **dotenv** — com **58 comandos 100% em Português do Brasil** e personalidade própria.

Toda a camada de dados fica isolada em `src/database/repositories/` com `PRAGMA journal_mode = WAL`, permitindo conectar um futuro **Painel Web (Express / Next.js)** ao mesmo arquivo `data/bot.db` com leitura e escrita simultâneas sem travamentos.

---

## ✨ Um Bot só no lugar de 10 (34 comandos 100% PT-BR)

O **Zelo** unifica tudo que um servidor realmente usa — substituindo bots separados de Moderação, Anti-Raid, Tickets, Cargos por Botão, Níveis/XP, Sorteios, Voz Temporária, Mural de Estrelas, Aniversários, Contador de Membros, Respostas Automáticas, Mensagens Agendadas e Economia.

### 💙 Exclusivos do Zelo
- **`/zelo`**: Cantinho vivo do mascote com barra de felicidade, carinho, petiscos e moedas surpresa!
- **`/missoes`**: 3 missões diárias automáticas com prêmio de **+400 moedas** por botão.
- **`/loja`**: Vitrine com 3 abas (**Loja do Zelo**, **Cargos do Servidor**, **Mochila**) — Cores de Perfil, Títulos, Poção 2x XP, Amuleto da Sorte, Petisco Dourado e **Festa do Zelo (2x XP Global 15m)**!
- **`/bau`**: Baú de Moedas no chat + **Eventos Relâmpago Automáticos** em chats movimentados.
- **`/aniversario`**: Agenda de aniversários com parabéns automáticos no dia.

### ⚙️ Administração & Automação (`10`)
- **`/painel`**: Central única com 4 abas (**Canais**, **Cargos**, **Proteção e XP**, **Voz e Mural**), **✨ Auto-Configurar Canais (1 clique)**, **🩺 Diagnóstico de Saúde (0–100%)** e **💾 Exportar Backup (.json)**.
- **`/respostas`**: Respostas automáticas por palavra-chave (ex: `ip`, `regras`, `site`).
- **`/contador`**: Canal contador automático de membros no topo do servidor.
- **`/agendar`**: Mensagens recorrentes automáticas em qualquer canal.
- **`/painel-chamados`**, **`/painel-cargos`**, **`/verificacao-painel`**, **`/cargos-nivel`**, **`/filtro-palavras`**, **`/bloqueio-geral`**.
- **Escudo Anti-Raid + Escalonamento de 3 Avisos** integrados automaticamente.

### 🛡️ Moderação (`5`)
- **`/moderar`**: Ficha completa com botões de **Aviso**, **Silenciar 10m/1h**, **Remover Silenciamento**, **Expulsar**, **Banir** e **Ver Histórico**.
- **`/limpar`**, **`/trancar`**, **`/modo-lento`**, **`/desbanir`**.

### 🌟 Comunidade, Economia, Diversão & Utilidades (`19`)
- **Comunidade:** `/zelo`, `/perfil` *(botões de Editar Biografia e Dar Reputação)*, `/classificacao` *(Níveis + Mais Ricos)*, `/sorteio` *(`criar` e `resortear`)*, `/sugerir`, `/aniversario`.
- **Economia & Loja:** `/banco` *(`saldo`, `depositar`, `sacar` + botões rápidos)*, `/diario`, `/pagar`, `/apostar`, `/loja`, `/missoes`, `/bau`.
- **Diversão:** `/perguntas` (+150 moedas), `/forca` (+200 moedas), `/enquete`.
- **Utilidades:** `/ajuda`, `/sobre` *(história + latência + tempo online)*, `/anunciar`.

---

## 🛠️ Configuração no Discord Developer Portal

1. Acesse o [Discord Developer Portal](https://discord.com/developers/applications) e crie sua aplicação (dica: dê o nome **Zelo**!).
2. Em **General Information**, copie o **Application ID** (`CLIENT_ID`).
3. Em **Bot**:
   - Copie o token (`DISCORD_TOKEN`).
   - Ative **Server Members Intent** e **Message Content Intent**.
4. Em **OAuth2 → URL Generator**, marque `bot` + `applications.commands` e dê permissão de **Administrador** (ou as permissões individuais de moderação, canais, voz e cargos).
5. Coloque o cargo do **Zelo** acima dos cargos que ele vai gerenciar.

---

## 🚀 Instalação e Execução

```bash
# 1. Instalar dependências (bot + site/dashboard)
npm install

# 2. Copiar .env.example para .env e preencher as chaves

# 3. Registrar os 34 comandos slash
npm run deploy

# 4. Iniciar o Zelo (Bot)
npm start

# 5. Iniciar o Site + Dashboard Web (em outro terminal)
npm run web
```

### 🌐 Configurar Login com Discord no Dashboard Web
1. No [Discord Developer Portal](https://discord.com/developers/applications) → aba **OAuth2**:
   - Copie o **Client Secret** e coloque em `DISCORD_CLIENT_SECRET` no `.env`.
   - Em **Redirects**, adicione `http://localhost:3000/auth/callback` (ou a URL pública do seu domínio + `/auth/callback`).
2. Acesse `http://localhost:3000` (Landing Page), `/painel` (Dashboard por servidor), `/termos` e `/privacidade` (prontos para colar no Discord Developer Portal!).
   - *Dica:* Se `DISCORD_CLIENT_SECRET` ainda estiver vazio, o site abre automaticamente em **Modo Prévia Local** para você testar o painel no navegador!
