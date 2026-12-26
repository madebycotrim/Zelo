(() => {
  let state = null;
  let currentGifAction = 'idle';
  let activeMinigame = 'futebol';
  let currentRiddle = null;

  function pickNextRiddle() {
    const pool = state?.catalog?.riddles || [];
    if (!pool.length) return null;
    const filtered = pool.length > 1 && currentRiddle ? pool.filter((r) => r.id !== currentRiddle.id) : pool;
    currentRiddle = filtered[Math.floor(Math.random() * filtered.length)];
    return currentRiddle;
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = String(msg || '').replace(/\*\*/g, '').replace(/`/g, '');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 3800);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || `Erro HTTP ${res.status}`);
    return data;
  }

  function buildPetGifUrl(pet, action = 'idle') {
    const p = new URLSearchParams({
      color: pet.color || 'azul',
      action: pet.is_sleeping ? 'sleep' : action,
      hat: pet.equipped_hat || 'none',
      outfit: pet.equipped_outfit || 'lenco',
      eyewear: pet.equipped_eyewear || 'none',
      bg: pet.equipped_bg || 'quarto',
      decor: pet.equipped_decor || 'none',
      toy: pet.equipped_toy || 'none',
      level: String(pet.level || 2),
      stage: pet.stage?.key || 'filhote',
    });
    return `/api/public/pet-preview.gif?${p.toString()}`;
  }

  function renderFoodSelect(inventory, shop) {
    const sel = document.getElementById('cabine-food-select');
    if (!sel) return;
    const shopMap = new Map((shop || []).map((i) => [i.id, i]));
    const forgedElixir = { id: 'food_elixir_nebula', emoji: '🌌', name: 'Elixir da Nebulosa', category: 'comida' };
    shopMap.set(forgedElixir.id, forgedElixir);

    const foods = (inventory || [])
      .map((r) => ({ item: shopMap.get(r.item_id), qty: r.quantity }))
      .filter((x) => x.item && x.item.category === 'comida');

    const prev = sel.value;
    sel.innerHTML =
      '<option value="free_snack">🍪 Cookie Estelar (Emergência até 50%)</option>' +
      foods
        .map((f) => `<option value="${esc(f.item.id)}">${esc(f.item.emoji)} ${esc(f.item.servingName || f.item.name)} (x${f.qty})</option>`)
        .join('');
    if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  }

  function renderMinigameBox() {
    const box = document.getElementById('cabine-minigame-box');
    const games = state?.catalog?.minigames;
    if (!box || !games) return;
    const g = games[activeMinigame] || games.futebol;
    if (!g) return;

    document.querySelectorAll('[data-mg]').forEach((btn) => {
      const active = btn.dataset.mg === g.key;
      btn.classList.toggle('btn-gold', active);
      btn.classList.toggle('btn-line', !active);
    });

    const cond = state?.playConditions?.[g.key] || null;
    const statusLine = cond?.refused
      ? `<div style="font-size:.84rem;color:#fbbf24;margin-bottom:8px;">⚠️ <strong>${esc(cond.tag)}:</strong> ${esc(cond.hint || 'Seu monstrinho não quer brincar disso agora!')}</div>`
      : cond?.bonusLabel
      ? `<div style="font-size:.84rem;color:#4ade80;margin-bottom:8px;">✨ ${esc(cond.bonusLabel)}</div>`
      : '';

    let riddleHtml = '';
    let choices = g.choices || [];
    if (g.key === 'charada') {
      const riddle = currentRiddle || pickNextRiddle();
      if (riddle) {
        riddleHtml = `<div style="font-size:.88rem;margin-bottom:8px;font-style:italic;">"${esc(riddle.question)}"</div>`;
        choices = riddle.options.map((opt, idx) => ({
          key: `${riddle.id}:${idx}`,
          emoji: opt.emoji,
          label: opt.label,
        }));
      }
    }

    box.innerHTML = `
      <div style="margin-bottom:6px;"><strong>${esc(g.emoji)} ${esc(g.title)}</strong></div>
      ${statusLine}
      ${riddleHtml}
      <div class="pet-action-grid">
        ${choices
          .map(
            (ch) =>
              `<button type="button" class="btn ${cond?.refused ? 'btn-line' : 'btn-gold'} btn-sm" data-mg-choice="${esc(ch.key)}">${esc(ch.emoji)} ${esc(ch.label)}</button>`
          )
          .join('')}
      </div>
    `;

    box.querySelectorAll('[data-mg-choice]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api('/api/me/cabine/care', {
            method: 'POST',
            body: JSON.stringify({ action: 'play', game: g.key, choice: btn.dataset.mgChoice }),
          });
          if (g.key === 'charada') pickNextRiddle();
          currentGifAction = res.gifAction || 'idle';
          state.pet = res.pet;
          state.inventory = res.inventory || state.inventory;
          state.materials = res.materials || state.materials;
          renderPet(res.pet);
          renderDailyAndAchievements(res.daily, res.achievements);
          renderForgeAndClass(res.pet, state.materials, state.ownedCosmetics, state.catalog);
          toast(res.message);
        } catch (err) {
          toast(err.message);
        }
      });
    });
  }

  function renderForgeAndClass(pet, materials, ownedList, catalog) {
    const matBox = document.getElementById('cabine-materials-box');
    const forgeBox = document.getElementById('cabine-forge-list');
    const mats = catalog?.materials || {};
    const owned = new Set(ownedList || []);

    if (matBox) {
      matBox.innerHTML = Object.values(mats)
        .map(
          (m) =>
            `<div class="service-row"><span>${esc(m.emoji)} <strong>${esc(m.name)}</strong></span><span class="service-pill">${materials?.[m.id] || 0}</span></div>`
        )
        .join('');
    }

    if (forgeBox) {
      const recipes = catalog?.forge || [];
      forgeBox.innerHTML = recipes
        .map((r) => {
          const already = r.category !== 'comida' && owned.has(r.id);
          const reqs = Object.entries(r.ingredients)
            .map(([id, q]) => `${mats[id]?.emoji || ''}${materials?.[id] || 0}/${q}`)
            .join(' + ');
          return `
            <div class="service-row">
              <div>
                <strong>${esc(r.emoji)} ${esc(r.name)}</strong>
                <div style="font-size:.78rem;opacity:.75;">${esc(reqs)} — ${esc(r.desc)}</div>
              </div>
              <button type="button" class="btn ${already ? 'btn-line' : 'btn-gold'} btn-sm" data-forge="${esc(r.id)}" ${already ? 'disabled' : ''}>
                ${already ? '✅ Forjado' : '⚒️ Forjar'}
              </button>
            </div>`;
        })
        .join('');

      forgeBox.querySelectorAll('[data-forge]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const res = await api('/api/me/cabine/forge', {
              method: 'POST',
              body: JSON.stringify({ recipeId: btn.dataset.forge }),
            });
            currentGifAction = 'forge';
            toast(res.message);
            await load();
          } catch (err) {
            toast(err.message);
          }
        });
      });
    }

    const classWrap = document.getElementById('cabine-class-wrap');
    const classList = document.getElementById('cabine-class-list');
    if (classWrap && classList) {
      if (pet.level >= 10) {
        classWrap.style.display = 'block';
        const classes = Object.values(catalog?.classes || {});
        classList.innerHTML = classes
          .map((cl) => {
            const active = pet.guardian_class === cl.key;
            return `
              <div class="service-row">
                <div>
                  <strong>${esc(cl.emoji)} ${esc(cl.label)}</strong>
                  <div style="font-size:.78rem;opacity:.75;">${esc(cl.desc)}</div>
                </div>
                <button type="button" class="btn ${active ? 'btn-line' : 'btn-gold'} btn-sm" data-class-pick="${esc(cl.key)}" ${active ? 'disabled' : ''}>
                  ${active ? '✅ Ativa' : 'Escolher'}
                </button>
              </div>`;
          })
          .join('');
        classList.querySelectorAll('[data-class-pick]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const res = await api('/api/me/cabine/class', {
                method: 'POST',
                body: JSON.stringify({ classKey: btn.dataset.classPick }),
              });
              toast(res.message);
              await load();
            } catch (err) {
              toast(err.message);
            }
          });
        });
      } else {
        classWrap.style.display = 'none';
      }
    }
  }

  function renderPet(pet) {
    document.getElementById('adopt-section').style.display = 'none';
    document.getElementById('pet-dashboard').style.display = 'grid';

    const isEgg = pet.stage?.key === 'ovo';
    const eggGrid = document.getElementById('egg-action-grid');
    const adultWrap = document.getElementById('adult-care-wrap');
    if (eggGrid) eggGrid.style.display = isEgg ? 'grid' : 'none';
    if (adultWrap) adultWrap.style.display = isEgg ? 'none' : 'block';

    document.getElementById('kpi-pet-level').textContent = `Nv. ${pet.level}`;
    document.getElementById('kpi-pet-care').textContent = `${pet.total_care || 0} / ${pet.wins || 0}🏆`;
    document.getElementById('cabine-pet-badge').textContent = `${pet.name} • ${pet.mood}`;
    document.getElementById('cabine-pet-stage').textContent = `${pet.stage?.title || ''} • ${pet.xp}/${pet.next_level_xp} XP`;
    document.getElementById('cabine-pet-gif').src = buildPetGifUrl(pet, currentGifAction);

    const atmoEl = document.getElementById('pet-atmo-strip');
    if (atmoEl && state?.atmosphere?.bonus) {
      atmoEl.textContent = `${state.atmosphere.bonus.label}`;
    }

    const bondEl = document.getElementById('cabine-bond-strip');
    if (bondEl) {
      const bondText = pet.bond ? `${pet.bond.emoji} ${pet.bond.title} (${pet.bond.xp} ❤️)` : '🤍 Conhecido';
      const clsText = pet.guardianClass ? `${pet.guardianClass.emoji} ${pet.guardianClass.label}` : pet.level >= 10 ? 'Escolha abaixo!' : 'Libera no Nv.10';
      const wishHtml = pet.wish
        ? `<div class="service-row"><span>💭 Desejo Atual (+60🪙 +25XP)</span><span class="service-pill">${esc(pet.wish.emoji)} ${esc(pet.wish.label)}</span></div>`
        : '';
      const biomeHtml = pet.biome
        ? `<div class="service-row"><span>${esc(pet.biome.emoji)} Bioma (${esc(pet.biome.name)})</span><span class="service-pill">${esc(pet.biome.passive)}</span></div>`
        : '';
      const comboHtml = pet.combo
        ? `<div class="service-row"><span>✨ Combo Temático Ativo</span><span class="service-pill">${esc(pet.combo.emoji)} ${esc(pet.combo.name)} (${esc(pet.combo.bonus)})</span></div>`
        : '';
      bondEl.innerHTML = `
        <div class="service-row"><span>❤️ Vínculo &amp; Sequência</span><span class="service-pill">${esc(bondText)} • 🔥 ${pet.care_streak || 0}d</span></div>
        <div class="service-row"><span>🧭 Classe de Guardião</span><span class="service-pill">${esc(clsText)}</span></div>
        ${biomeHtml}
        ${comboHtml}
        ${wishHtml}
      `;
    }

    const dreamBtn = document.getElementById('btn-dream-open');
    const dreamBox = document.getElementById('cabine-dream-box');
    if (dreamBtn) dreamBtn.style.display = pet.is_sleeping ? '' : 'none';
    if (dreamBox && !pet.is_sleeping) dreamBox.style.display = 'none';

    const stats = [
      ['hunger', pet.hunger],
      ['energy', pet.energy],
      ['happy', pet.happiness],
      ['hygiene', pet.hygiene],
    ];
    for (const [key, val] of stats) {
      const pct = Math.max(0, Math.min(100, Number(val) || 0));
      document.getElementById(`st-${key}`).textContent = `${pct}%`;
      document.getElementById(`bar-${key}`).style.width = `${pct}%`;
    }

    const tipEl = document.getElementById('pet-next-tip');
    let recommended = 'pet';
    let tipText = `✨ ${pet.name} está ótimo! Jogue um minijogo ou faça uma expedição com encontro interativo.`;
    if (isEgg) {
      recommended = 'warm';
      tipText = `🥚 Faltam ${Math.max(0, pet.next_level_xp - pet.xp)} XP para o Ovo Estelar chocar! Clique em Aquecer ou Cantar.`;
    } else if (pet.is_sleeping) {
      recommended = 'wake';
      tipText = `🌙 ${pet.name} está descansando (energia sobe continuamente e a fome quase não cai!).`;
    } else if (pet.hunger < 45) {
      recommended = 'feed';
      tipText = `🍲 ${pet.name} está com fome (${pet.hunger}%). Escolha uma comida e clique em Alimentar!`;
    } else if (pet.energy < 35) {
      recommended = 'sleep';
      tipText = `⚡ Energia baixa (${pet.energy}%). Coloque ${pet.name} para Dormir!`;
    } else if (pet.hygiene < 45) {
      recommended = 'bath';
      tipText = `🫧 Hora da Fonte Estelar (${pet.hygiene}%)! 1 banho deixa 100% limpo.`;
    }
    if (tipEl) tipEl.textContent = tipText;
    document.querySelectorAll('[data-care]').forEach((btn) => {
      const act = btn.dataset.care;
      const isRec = act === recommended;
      btn.classList.toggle('btn-gold', isRec);
      btn.classList.toggle('btn-line', !isRec);
      // Oculta na web o que não faz sentido no estado atual!
      if (act === 'feed') btn.style.display = pet.hunger >= 85 ? 'none' : '';
      if (act === 'bath') btn.style.display = pet.hygiene > 65 ? 'none' : '';
      if (act === 'sleep') btn.style.display = pet.is_sleeping || pet.energy >= 75 ? 'none' : '';
      if (act === 'wake') btn.style.display = pet.is_sleeping ? '' : 'none';
    });

    document.getElementById('edit-pet-name').value = pet.name || '';
    document.getElementById('edit-pet-color').value = pet.color || 'azul';
    document.getElementById('edit-pet-bg').value = pet.equipped_bg || 'quarto';
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || 'none'; };
    setVal('edit-pet-hat', pet.equipped_hat);
    setVal('edit-pet-outfit', pet.equipped_outfit);
    setVal('edit-pet-eyewear', pet.equipped_eyewear);
    setVal('edit-pet-decor', pet.equipped_decor);
    setVal('edit-pet-toy', pet.equipped_toy);

    renderFoodSelect(state?.inventory, state?.catalog?.shop);
    renderMinigameBox();
  }

  function renderDailyAndAchievements(daily, achievements) {
    const dailyEl = document.getElementById('cabine-daily-box');
    if (dailyEl && daily) {
      dailyEl.innerHTML = [
        ['🍲 Alimentar 1x', daily.fed],
        ['🎪 Jogar 1 Minijogo', daily.played],
        ['🧭 Fazer 1 Expedição', daily.explored],
      ]
        .map(
          ([label, done]) =>
            `<div class="service-row"><span>${label}</span><span class="service-pill ${done ? '' : 'warn'}">${done ? '✅ Concluído' : 'Pendente'}</span></div>`
        )
        .join('');
    }

    const achEl = document.getElementById('cabine-achievements');
    if (achEl && Array.isArray(achievements)) {
      achEl.innerHTML = achievements
        .map(
          (a) =>
            `<div class="service-row"><div><strong>${a.emoji} ${esc(a.name)}</strong><div style="font-size:.8rem;opacity:.72;">${esc(a.desc)} (+${a.coins} moedas)</div></div><span class="service-pill ${a.unlocked ? '' : 'warn'}">${a.unlocked ? '🏅 Desbloqueada' : '🔒 Bloqueada'}</span></div>`
        )
        .join('');
    }
  }

  function populateCatalog(catalog, ownedList) {
    const colorSel = document.getElementById('edit-pet-color');
    const adoptColorSel = document.getElementById('adopt-color');
    const owned = new Set(ownedList || []);
    const colors = Object.entries(catalog?.colors || {});
    if (colors.length) {
      const starterHtml = colors
        .filter(([, v]) => v.starter)
        .map(([k, v]) => `<option value="${esc(k)}">${esc(v.label || k)}</option>`)
        .join('');
      const ownedColorHtml = colors
        .filter(([k, v]) => v.starter || owned.has(`color_${k}`))
        .map(([k, v]) => `<option value="${esc(k)}">${esc(v.label || k)}</option>`)
        .join('');
      colorSel.innerHTML = ownedColorHtml || starterHtml;
      adoptColorSel.innerHTML = starterHtml;
    }

    const allCosmetics = catalog?.allCosmetics || catalog?.shop || [];
    const fillSlot = (elId, slot, defaultOpt) => {
      const el = document.getElementById(elId);
      if (!el) return;
      const items = allCosmetics.filter((i) => i.slot === slot && owned.has(i.id));
      el.innerHTML =
        defaultOpt +
        items.map((i) => `<option value="${esc(i.visual || i.id)}">${esc(i.emoji)} ${esc(i.name)}</option>`).join('');
    };
    fillSlot('edit-pet-bg', 'bg', '<option value="quarto">🔭 Cabine Estelar (Padrão)</option>');
    fillSlot('edit-pet-hat', 'hat', '<option value="none">Sem chapéu</option>');
    fillSlot('edit-pet-outfit', 'outfit', '<option value="none">Sem traje</option><option value="lenco">Lenço do Zelo</option>');
    fillSlot('edit-pet-eyewear', 'eyewear', '<option value="none">Sem óculos</option>');
    fillSlot('edit-pet-decor', 'decor', '<option value="none">Sem móvel</option>');
    fillSlot('edit-pet-toy', 'toy', '<option value="none">Sem companheiro</option>');

    const shop = catalog?.shop || [];
    const bazEl = document.getElementById('cabine-bazaar');
    if (bazEl) {
      bazEl.innerHTML =
        shop
          .filter((i) => i.category === 'comida' || !owned.has(i.id))
          .slice(0, 18)
          .map(
            (i) => `
          <div class="service-row">
            <div>
              <strong>${esc(i.emoji)} ${esc(i.name)}</strong>
              <div style="font-size:.78rem;opacity:.72;">${esc(i.desc)}</div>
            </div>
            <button type="button" class="btn btn-gold btn-sm" data-buy-pet="${esc(i.id)}">${i.price} 🪙</button>
          </div>`
          )
          .join('') || '<div class="service-row"><span>🎉 Você já colecionou todos os itens em destaque!</span></div>';

      bazEl.querySelectorAll('[data-buy-pet]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const res = await api('/api/me/cabine/buy', {
              method: 'POST',
              body: JSON.stringify({ itemId: btn.dataset.buyPet }),
            });
            toast(res.message);
            await load();
          } catch (err) {
            toast(err.message);
          }
        });
      });
    }
  }

  function renderTopPets(list) {
    const el = document.getElementById('cabine-top-pets');
    if (!el) return;
    if (!list?.length) {
      el.innerHTML = '<div class="service-row"><span>Nenhum monstrinho ainda. Seja o primeiro!</span></div>';
      return;
    }
    el.innerHTML = list
      .map(
        (p, idx) => `
      <div class="service-row">
        <div>
          <strong>#${idx + 1} ${esc(p.name)}</strong>
          <div style="font-size:.82rem;opacity:.72;">${esc(p.stage)} • ${esc(p.color)} • 🔥 ${p.streak || 0}d</div>
        </div>
        <span class="service-pill">Nv. ${p.level}</span>
      </div>`
      )
      .join('');
  }

  async function load() {
    try {
      state = await api('/api/me/cabine');
      document.getElementById('cabine-user-name').textContent = `Cabine de ${state.user.username}`;
      document.getElementById('cabine-user-avatar').src = state.user.avatar;

      const totalCoins = (state.economy?.wallet || 0) + (state.economy?.bank || 0);
      document.getElementById('kpi-coins').textContent = totalCoins.toLocaleString('pt-BR');
      document.getElementById('kpi-level').textContent = `Nv. ${state.levels?.maxLevel || 0}`;

      populateCatalog(state.catalog, state.ownedCosmetics);
      renderTopPets(state.topPets);

      if (state.pet) {
        renderPet(state.pet);
        renderDailyAndAchievements(state.daily, state.achievements);
        renderForgeAndClass(state.pet, state.materials, state.ownedCosmetics, state.catalog);
      } else {
        document.getElementById('kpi-pet-level').textContent = 'Sem mascote';
        document.getElementById('kpi-pet-care').textContent = '0';
        document.getElementById('adopt-section').style.display = 'block';
        document.getElementById('pet-dashboard').style.display = 'none';
      }
    } catch (err) {
      toast(err.message);
    }
  }

  document.getElementById('adopt-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/me/cabine/adopt', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('adopt-name').value.trim(),
          color: document.getElementById('adopt-color').value,
          personality: document.getElementById('adopt-personality').value,
        }),
      });
      toast(`🥚 ${res.pet.name} chegou como Ovo Estelar na sua Cabine!`);
      await load();
    } catch (err) {
      toast(err.message);
    }
  });

  document.querySelectorAll('[data-care]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const action = btn.dataset.care;
        const body = { action };
        if (action === 'feed') {
          body.foodId = document.getElementById('cabine-food-select')?.value || 'free_snack';
        }
        const res = await api('/api/me/cabine/care', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        currentGifAction = res.gifAction || 'idle';
        state.pet = res.pet;
        state.inventory = res.inventory || state.inventory;
        renderPet(res.pet);
        renderDailyAndAchievements(res.daily, res.achievements);
        toast(res.message);
      } catch (err) {
        toast(err.message);
      }
    });
  });

  document.getElementById('btn-dream-open')?.addEventListener('click', async () => {
    try {
      const rolled = await api('/api/me/cabine/dream/roll', { method: 'POST', body: '{}' });
      const box = document.getElementById('cabine-dream-box');
      if (!box || !rolled.dream) return;
      box.style.display = 'block';
      box.innerHTML = `
        <div style="margin-bottom:8px;">
          <strong>✨ ${esc(rolled.dream.title)}</strong>
          <div style="font-size:.86rem;margin-top:4px;">${esc(rolled.dream.prompt.replace(/\*\*/g, ''))}</div>
        </div>
        <div class="pet-action-grid">
          ${rolled.dream.choices
            .map(
              (ch, idx) =>
                `<button type="button" class="btn btn-gold btn-sm" data-dream-idx="${idx}">${esc(ch.emoji)} ${esc(ch.label)}</button>`
            )
            .join('')}
        </div>
      `;
      box.querySelectorAll('[data-dream-idx]').forEach((cBtn) => {
        cBtn.addEventListener('click', async () => {
          try {
            const res = await api('/api/me/cabine/dream', {
              method: 'POST',
              body: JSON.stringify({
                dreamId: rolled.dream.id,
                choiceIdx: Number(cBtn.dataset.dreamIdx),
              }),
            });
            box.style.display = 'none';
            currentGifAction = res.gifAction || 'dream';
            state.pet = res.pet;
            state.inventory = res.inventory || state.inventory;
            state.materials = res.materials || state.materials;
            renderPet(res.pet);
            renderDailyAndAchievements(res.daily, res.achievements);
            renderForgeAndClass(res.pet, state.materials, state.ownedCosmetics, state.catalog);
            toast(res.message);
          } catch (err) {
            toast(err.message);
          }
        });
      });
    } catch (err) {
      toast(err.message);
    }
  });

  document.querySelectorAll('[data-mg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMinigame = btn.dataset.mg;
      renderMinigameBox();
    });
  });

  document.querySelectorAll('[data-explore]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const destination = btn.dataset.explore;
        const rolled = await api('/api/me/cabine/explore/roll', {
          method: 'POST',
          body: JSON.stringify({ destination }),
        });
        if (rolled.refused) {
          currentGifAction = rolled.gifAction || 'refuse_play';
          if (rolled.pet) state.pet = rolled.pet;
          renderPet(state.pet);
          if (rolled.achievements) renderDailyAndAchievements(state.daily, rolled.achievements);
          toast(rolled.message);
          return;
        }
        const box = document.getElementById('cabine-encounter-box');
        if (!box) return;
        box.style.display = 'block';
        box.innerHTML = `
          <div style="margin-bottom:8px;">
            <strong>${esc(rolled.destination.emoji)} ${esc(rolled.encounter.title)}</strong>
            <div style="font-size:.85rem;margin-top:4px;">${esc(rolled.encounter.prompt)}</div>
          </div>
          <div class="pet-action-grid">
            ${rolled.encounter.choices
              .map(
                (ch, idx) =>
                  `<button type="button" class="btn btn-gold btn-sm" data-enc-idx="${idx}">${esc(ch.emoji)} ${esc(ch.label)}</button>`
              )
              .join('')}
          </div>
        `;
        box.querySelectorAll('[data-enc-idx]').forEach((cBtn) => {
          cBtn.addEventListener('click', async () => {
            try {
              const res = await api('/api/me/cabine/explore', {
                method: 'POST',
                body: JSON.stringify({
                  destination,
                  encounterId: rolled.encounter.id,
                  choiceIdx: Number(cBtn.dataset.encIdx),
                }),
              });
              box.style.display = 'none';
              currentGifAction = res.gifAction || 'idle';
              state.pet = res.pet;
              state.inventory = res.inventory || state.inventory;
              state.materials = res.materials || state.materials;
              renderPet(res.pet);
              renderDailyAndAchievements(res.daily, res.achievements);
              renderForgeAndClass(res.pet, state.materials, state.ownedCosmetics, state.catalog);
              toast(res.message);
            } catch (err) {
              toast(err.message);
            }
          });
        });
      } catch (err) {
        toast(err.message);
      }
    });
  });

  document.getElementById('appearance-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/me/cabine/appearance', {
        method: 'PATCH',
        body: JSON.stringify({
          name: document.getElementById('edit-pet-name').value.trim(),
          color: document.getElementById('edit-pet-color').value,
          equipped_bg: document.getElementById('edit-pet-bg').value,
          equipped_hat: document.getElementById('edit-pet-hat').value,
          equipped_outfit: document.getElementById('edit-pet-outfit')?.value || 'none',
          equipped_eyewear: document.getElementById('edit-pet-eyewear')?.value || 'none',
          equipped_decor: document.getElementById('edit-pet-decor')?.value || 'none',
          equipped_toy: document.getElementById('edit-pet-toy')?.value || 'none',
        }),
      });
      currentGifAction = 'idle';
      if (res.playConditions) state.playConditions = res.playConditions;
      if (res.expeditionConditions) state.expeditionConditions = res.expeditionConditions;
      renderPet(res.pet);
      if (res.achievements) renderDailyAndAchievements(state.daily, res.achievements);
      toast(res.pet?.combo ? `✨ Combo ativado: ${res.pet.combo.emoji} ${res.pet.combo.name} (${res.pet.combo.bonus})!` : '✨ Visual do monstrinho atualizado!');
    } catch (err) {
      toast(err.message);
    }
  });

  function updateAdoptPreview() {
    const img = document.getElementById('adopt-preview-gif');
    const badge = document.getElementById('adopt-preview-badge');
    const color = document.getElementById('adopt-color')?.value || 'azul';
    const name = document.getElementById('adopt-name')?.value?.trim() || 'Zelinho';
    if (badge) badge.textContent = `${name} • ${color}`;
    if (img) img.src = `/api/public/pet-preview.gif?color=${encodeURIComponent(color)}&action=idle&outfit=lenco&bg=quarto`;
  }
  document.getElementById('adopt-color')?.addEventListener('change', updateAdoptPreview);
  document.getElementById('adopt-name')?.addEventListener('input', updateAdoptPreview);

  load();
})();
