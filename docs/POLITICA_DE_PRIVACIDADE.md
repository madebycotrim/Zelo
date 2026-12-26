# Política de Privacidade — Observatório do Zelo

**Última atualização:** Dezembro de 2026

Esta Política de Privacidade explica de forma clara e transparente como o **Observatório do Zelo** (o aplicativo de Discord **"Zelo"** e o seu **Website / Painel Web**) coleta, utiliza, armazena e protege dados pessoais, em conformidade com a legislação brasileira vigente: **Lei Geral de Proteção de Dados Pessoais — LGPD (Lei nº 13.709/2018)** e resoluções da **ANPD** (incluindo as Resoluções CD/ANPD nº 2/2022, nº 15/2024, nº 18/2024 e nº 19/2024), **Marco Civil da Internet (Lei nº 12.965/2014 e Decreto nº 8.771/2016)**, **Estatuto da Criança e do Adolescente — ECA (Lei nº 8.069/1990)** e **ECA Digital (Lei nº 15.211/2025)**.

## 1. Papéis no Tratamento de Dados
- **Observatório do Zelo:** atua como operador/provedor técnico da aplicação e do painel web, processando os dados estritamente necessários para executar os comandos, automações e proteções ativadas em cada servidor.
- **Administradores de Servidores:** atuam como controladores locais quanto às configurações, mensagens personalizadas, canais de registros (logs), filtros e ações de moderação aplicadas em suas próprias comunidades.

## 2. Quais Dados Tratamos
Armazenamos apenas o mínimo indispensável em banco de dados isolado (SQLite em modo WAL) para o funcionamento dos recursos ativados:
- **Identificadores técnicos do Discord (IDs):** ID de servidores, canais, cargos, mensagens (para sorteios, enquetes, sugestões, mural de estrelas e chamados) e IDs de usuários.
- **Autenticação no Painel Web (Discord OAuth2):** ao entrar no Painel Web, recebemos exclusivamente o seu ID do Discord, nome de exibição, URL pública de avatar e a lista de servidores em que você possui permissão de Administrador. Não recebemos nem armazenamos seu e-mail ou senha do Discord.
- **Configurações do Servidor:** canais de logs, boas-vindas, despedida, sugestões, chamados, voz temporária, prefixo, whitelists do AutoMod/XP, regras de escalonamento de avisos, palavras proibidas, respostas automáticas, alertas RSS do YouTube e textos configurados pelo administrador.
- **Segurança, Auditoria e Moderação:** registros de infrações (tipo, motivo, duração e ID do moderador), metadados de chamados abertos/fechados e processamento **em memória temporária** de eventos para Anti-Nuke, Anti-Raid, Anti-Golpe/Phishing, Anti-Fake, Anti-Bot, Anti-Convite, Anti-CAPS, Anti-Flood, Anti-Ghost-Ping e rastreamento de convites.
- **Comunidade, Economia Fictícia e Monstrinhos:** nível, XP, saldo de moedas fictícias (sem valor monetário real), inventário da loja, missões, casamento simbólico, status AFK, biografia, reputação, dia/mês de aniversário (apenas quando cadastrado voluntariamente pelo usuário) e estado do monstrinho virtual.
- **Geração de Cartão de Boas-Vindas:** quando ativado pelo servidor, a imagem pública do avatar e o nome de exibição são processados em tempo real para gerar o cartão PNG de boas-vindas enviado no próprio canal do servidor, sem armazenamento permanente da imagem gerada.

## 3. O Que NÃO Coletamos
- Não coletamos senhas, e-mails, CPF, telefone, endereço residencial, dados bancários reais ou dados pessoais sensíveis (art. 5º, II, da LGPD).
- Não armazenamos histórico permanente de mensagens comuns do chat nem mensagens privadas (DMs). Conteúdos de mensagens são inspecionados apenas em memória no instante do envio para filtros de proteção e descartados em seguida.
- Não realizamos rastreamento publicitário, venda de dados ou perfilamento comercial.

## 4. Bases Legais do Tratamento (Art. 7º da LGPD)
- **Execução de contrato ou procedimentos preliminares (art. 7º, V):** para operar os comandos, painel web, economia virtual, chamados e automações solicitados pelo usuário ou administrador do servidor.
- **Legítimo interesse (art. 7º, IX):** para proteção da comunidade e da infraestrutura contra ataques, raids, nukes, golpes/phishing, spam, flood, invasões e abusos automatizados, sempre respeitando as legítimas expectativas e direitos dos titulares.
- **Consentimento (art. 7º, I):** para dados opcionais informados voluntariamente pelo titular, como biografia personalizada e data de aniversário, podendo ser revogado a qualquer momento pelos comandos do Bot.
- **Cumprimento de obrigação legal ou regulatória (art. 7º, II):** quando aplicável para atendimento de ordens judiciais específicas nos termos do Marco Civil da Internet (Lei nº 12.965/2014).

## 5. Cookies e Armazenamento Local no Website (Marco Civil e LGPD)
- **Cookie estritamente necessário (`zelo.sid`):** usado exclusivamente para manter sua sessão autenticada no Painel Web após o login via Discord OAuth2, configurado com flags `HttpOnly`, `SameSite=Lax` e `Secure` em HTTPS.
- **Armazenamento local do navegador (`localStorage`):** salva apenas preferências funcionais de interface (`zelo_selected_guild` e `zelo_selected_tab`) para preservar o servidor e a aba selecionados ao recarregar a página.
- **Zero cookies de rastreamento ou anúncios:** não utilizamos pixels de rastreamento, cookies de marketing ou redes de publicidade de terceiros.

## 6. Proteção de Crianças e Adolescentes (Art. 14 da LGPD, ECA e ECA Digital — Lei nº 15.211/2025)
- O Observatório do Zelo segue os princípios de **privacidade e segurança desde a concepção (*privacy & safety by design*)** e o **melhor interesse de crianças e adolescentes**.
- O uso do serviço observa a idade mínima exigida pela plataforma Discord no Brasil (13 anos), recomendando-se acompanhamento e supervisão de pais ou responsáveis legais para menores de 18 anos.
- **Nenhuma monetização predatória ou publicidade direcionada:** as moedas, loja e monstrinhos do Zelo são integralmente fictícios e recreativos, sem compra com dinheiro real, sem apostas financeiras e sem perfilamento comercial de menores.
- Oferecemos ferramentas ativas de proteção comunitária (Anti-Golpe/Phishing, Anti-Fake, Anti-Raid, filtro de palavras proibidas e portaria de verificação) que auxiliam administradores a manter ambientes mais seguros.

## 7. Compartilhamento e Transferência Internacional de Dados (Resolução CD/ANPD nº 19/2024)
- **Nunca vendemos, alugamos ou comercializamos dados pessoais.**
- Para o funcionamento técnico inerente à plataforma, o Zelo comunica-se com as APIs oficiais do **Discord Inc.** (sediado nos Estados Unidos), sob os termos e salvaguardas do próprio Discord, além de consultar feeds públicos RSS do **YouTube** quando o administrador ativa alertas de vídeo e carregar tipografias via **Google Fonts** no website.
- Dados somente poderão ser fornecidos a autoridades públicas brasileiras mediante requisição legal válida ou ordem judicial específica, conforme o art. 10 do Marco Civil da Internet.

## 8. Segurança da Informação e Incidentes (Resolução CD/ANPD nº 15/2024)
- Adotamos medidas técnicas e administrativas proporcionais para proteger os dados contra acessos não autorizados, destruição, perda ou alteração, incluindo: **Content-Security-Policy (CSP)** estrita contra XSS, proteção **CSRF Same-Origin** e **OAuth2 `state`** criptográfico, regeneração de sessão contra *Session Fixation*, validação contra **IDOR** em operações de canais/servidores, *rate limiting* contra ataques DoS/flood e cabeçalhos `X-Frame-Options: DENY` e `HSTS`.
- Em caso de incidente de segurança que possa acarretar **risco ou dano relevante** aos titulares, comunicaremos a **ANPD** e os titulares afetados dentro dos prazos estabelecidos pela **Resolução CD/ANPD nº 15/2024**, mantendo registro interno dos incidentes nos termos da regulamentação.

## 9. Retenção, Portabilidade e Exclusão de Dados
- Os dados de configuração permanecem armazenados enquanto o Zelo estiver ativo no servidor. Administradores podem exportar e portar suas configurações a qualquer momento em formato aberto (`.json`) pelo botão **Backup** no Painel Web.
- Dados opcionais do usuário (aniversário, biografia, modo AFK) podem ser removidos diretamente pelos comandos do Bot.
- Ao remover o Bot do servidor ou mediante solicitação do titular/administrador, os dados vinculados serão excluídos ou anonimizados, ressalvadas hipóteses legais de guarda obrigatória.

## 10. Seus Direitos como Titular (Art. 18 da LGPD)
Nos termos do art. 18 da LGPD, você tem direito a solicitar a qualquer momento:
- **Confirmação** da existência de tratamento e **acesso** aos seus dados pessoais;
- **Correção** de dados incompletos, inexatos ou desatualizados;
- **Anonimização, bloqueio ou eliminação** de dados desnecessários, excessivos ou tratados em desconformidade com a lei;
- **Portabilidade** dos dados de configuração do servidor (via exportação `.json`);
- **Eliminação** de dados tratados com base no consentimento e **revogação do consentimento**;
- **Informação** sobre entidades com as quais houve compartilhamento e **oposição** a tratamentos irregulares;
- **Petição** perante a **Autoridade Nacional de Proteção de Dados (ANPD)** caso entenda que seus direitos não foram atendidos.

## 11. Canal de Privacidade e Encarregado (Resoluções CD/ANPD nº 2/2022 e nº 18/2024)
- Enquanto agente de tratamento de pequeno porte, mantemos canal direto e transparente para atendimento de solicitações de titulares e comunicações com a ANPD através do servidor oficial de suporte ou do repositório do projeto **Observatório do Zelo**.
- As solicitações de titulares serão respondidas em prazo razoável, respeitando os prazos previstos na LGPD e nas resoluções da ANPD.

## 12. Alterações nesta Política
- Esta Política de Privacidade pode ser atualizada para refletir melhorias técnicas ou novas normas legais e regulatórias. A data da última atualização estará sempre indicada no topo deste documento.

*Nota informativa: este documento foi estruturado com base na legislação brasileira vigente para garantir transparência e conformidade técnica. Em caso de expansão comercial de larga escala, recomenda-se revisão adicional por profissional jurídico especializado em Direito Digital.*
