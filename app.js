(() => {
  'use strict';
  const cfg = window.COPA_CONFIG || {};
  const ready = typeof cfg.SUPABASE_URL === 'string' && cfg.SUPABASE_URL.startsWith('https://') && !!cfg.SUPABASE_ANON_KEY;
  const $ = id => document.getElementById(id);
  const rounds = ['PRIMEIRA FASE','OITAVAS DE FINAL','QUARTAS DE FINAL','SEMIFINAIS','GRANDE FINAL'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const spotifyLinks = {
    'Eu Te Seguro (Ao Vivo)': 'https://open.spotify.com/track/4V2rUOmaevK0C1bKAkeFf5',
    'Posso Até Não Te Dar Flores': 'https://open.spotify.com/track/460wiqQRw27a2OHTCegXKF',
    'Ignora (Ao Vivo)': 'https://open.spotify.com/track/7dNXSf4lS30n1lBfFavQK5',
    'P do Pecado (Ao Vivo)': 'https://open.spotify.com/track/7EknynLJTt9YMm1HL37s5D',
    'Tubarões (Ao Vivo)': 'https://open.spotify.com/track/6Emsu0BaMpG0ilZCRT8KHZ',
    'Me Postou No Daily, Festa Do Big G': 'https://open.spotify.com/track/4ATO632UaFTJltxCbfBpHI',
    'Sequência Feiticeira (Feat. MC Nito)': 'https://open.spotify.com/track/65TSH8ATuwnktVzSuR9s14',
    'Gauchinha (Feat. MC Luuky)': 'https://open.spotify.com/track/3DbrjTOeZOiJviYLjuGudP',
    'End of Beginning': 'https://open.spotify.com/track/3qhlB30KknSejmIvZZLjOD',
    'Babydoll': 'https://open.spotify.com/track/7yNf9YjeO5JXUE3JEBgnYc',
    'back to friends': 'https://open.spotify.com/track/0FTmksd2dxiE5e3rWyJXs6',
    'Beauty and a Beat': 'https://open.spotify.com/track/190jyVPHYjAqEaOGmMzdyk',
    'SWIM': 'https://open.spotify.com/track/5L9ppEm4Bq9fkrrAQ5c1Ib',
    'Man I Need': 'https://open.spotify.com/track/0mYXRQpTGjaLJt1l9MY4ps',
    'The Fate of Ophelia': 'https://open.spotify.com/track/0Gms8M0f1kJxAA2pXuLdtI'
  };
  const spotifyId = url => (url || '').match(/track\/([A-Za-z0-9]+)/)?.[1];
  const makeId = () => (crypto?.randomUUID ? crypto.randomUUID() : `voter-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  let voterId = localStorage.getItem('copa-voter-id');
  if (!voterId) { voterId = makeId(); localStorage.setItem('copa-voter-id', voterId); }
  let db, nickname = '', allMatches = [], participants = [], activeRound = 0, activeIndex = 0, channel;
  const say = t => { $('status').textContent = t; };
  const currentMatches = () => allMatches.filter(m => Number(m.round) === activeRound).sort((a,b) => a.match_index-b.match_index);
  const spotifyBlock = track => {
    const id = spotifyId(track?.spotify_url);
    if (id) return `<iframe title="Spotify ${esc(track.track)}" src="https://open.spotify.com/embed/track/${id}?utm_source=generator&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
    const query = encodeURIComponent(`${track?.track || ''} ${track?.artist || ''}`);
    return `<a class="spotify-search" href="https://open.spotify.com/search/${query}" target="_blank" rel="noopener">♫ Abrir esta música no Spotify <span>↗</span></a><p class="hint mini">O player incorporado será exibido quando o link direto da faixa for adicionado.</p>`;
  };
  const trackCard = (track, side) => `<article class="song" data-side="${side}">${spotifyBlock(track)}<h3>${esc(track?.track || 'Música')}</h3><div class="artist">${esc(track?.artist || '')}</div><button class="primary vote-btn" data-side="${side}">Votar nesta música</button></article>`;
  async function load() {
    const [mr, pr] = await Promise.all([
      db.from('matches').select('*').order('round').order('match_index'),
      db.from('participants').select('voter_id,nickname,created_at').order('created_at')
    ]);
    if (mr.error) throw mr.error; if (pr.error) throw pr.error;
    allMatches = mr.data || []; participants = pr.data || [];
    renderParticipants(); await renderBracket();
    if (!allMatches.length) {
      $('duel').innerHTML = '<div class="empty">A Copa ainda não começou. O organizador precisa importar as 32 músicas e sortear os confrontos iniciais.</div>';
      $('round-label').textContent = rounds[0]; $('match-label').textContent = 'Aguardando o sorteio';
      $('advance-round').disabled = true; return;
    }
    const maxRound = Math.max(...allMatches.map(m => Number(m.round)));
    activeRound = Math.min(activeRound, maxRound);
    const list = currentMatches(); activeIndex = Math.min(activeIndex, Math.max(0, list.length-1));
    $('advance-round').disabled = activeRound >= 4;
    await renderMatch();
  }
  function renderParticipants() {
    $('participant-count').textContent = `${participants.length} participante${participants.length === 1 ? '' : 's'}`;
    $('participants').innerHTML = participants.map(p => `<span class="person">${esc(p.nickname)}</span>`).join('');
  }
  async function renderMatch() {
    const list = currentMatches(), m = list[activeIndex];
    if (!m) { $('duel').innerHTML = '<div class="empty">Aguardando a próxima fase.</div>'; return; }
    $('round-label').textContent = rounds[activeRound] || 'RODADA';
    $('match-label').textContent = `Confronto ${activeIndex+1} de ${list.length}`;
    $('duel').innerHTML = trackCard(m.track_a, 'a') + trackCard(m.track_b, 'b');
    const { data: myVote, error } = await db.from('votes').select('side').eq('match_id', m.id).eq('voter_id', voterId).maybeSingle();
    if (error) throw error;
    $('duel').querySelectorAll('.vote-btn').forEach(b => { b.disabled = !!myVote; b.textContent = myVote ? (myVote.side === b.dataset.side ? 'Seu voto' : 'Você já votou') : 'Votar nesta música'; });
    if (myVote) document.querySelector(`.song[data-side="${myVote.side}"]`)?.classList.add('selected');
    await refreshMatch(m);
    $('back').disabled = activeIndex === 0; $('forward').disabled = activeIndex >= list.length-1;
    $('vote-hint').textContent = myVote ? 'Voto registrado. Você pode acompanhar os votos e seguir para o próximo confronto.' : 'Escolha uma música. Seu voto ficará registrado com seu apelido.';
  }
  async function refreshMatch(m) {
    const { data, error } = await db.from('votes').select('nickname,voter_id,side').eq('match_id', m.id);
    if (error) throw error;
    const votes = data || [], a = votes.filter(v => v.side === 'a'), b = votes.filter(v => v.side === 'b');
    $('score').textContent = `${votes.length} de ${participants.length} votos`;
    $('votes-a').innerHTML = a.map(v => `<span class="voter">${esc(v.nickname)}</span>`).join('') || '<span class="hint">Ninguém votou ainda</span>';
    $('votes-b').innerHTML = b.map(v => `<span class="voter">${esc(v.nickname)}</span>`).join('') || '<span class="hint">Ninguém votou ainda</span>';
    $('count-a').textContent = a.length; $('count-b').textContent = b.length;
    const pct = participants.length ? 100 * votes.length / participants.length : 0;
    $('progress').style.width = `${Math.min(100,pct)}%`;
  }
  async function vote(side) {
    const m = currentMatches()[activeIndex]; if (!m) return;
    const { error } = await db.from('votes').insert({ match_id:m.id, voter_id:voterId, nickname, side });
    if (error) { say(error.code === '23505' ? 'Você já votou neste confronto.' : `Não foi possível registrar o voto: ${error.message}`); return; }
    say('Voto registrado!'); await renderMatch();
  }
  async function renderBracket() {
    const cols = await Promise.all(rounds.map(async (name,i) => {
      const group = allMatches.filter(m => Number(m.round) === i).sort((a,b) => a.match_index-b.match_index);
      const items = await Promise.all(group.map(async m => {
        const { data } = await db.from('votes').select('side').eq('match_id',m.id);
        const va=(data||[]).filter(v=>v.side==='a').length, vb=(data||[]).filter(v=>v.side==='b').length;
        return `<div class="bracket-item"><strong>${esc(m.track_a?.track || 'A definir')}</strong><br><small>${va} votos</small><br><span>vs.</span><br><strong>${esc(m.track_b?.track || 'A definir')}</strong><br><small>${vb} votos</small></div>`;
      }));
      return `<div class="bracket-col"><h3>${name}</h3>${items.join('') || '<div class="bracket-item muted">Aguardando vencedores</div>'}</div>`;
    }));
    $('bracket').innerHTML = cols.join('');
    const final = allMatches.find(m => Number(m.round) === 4);
    if (final) {
      const { data } = await db.from('votes').select('side').eq('match_id',final.id);
      const a=(data||[]).filter(v=>v.side==='a').length, b=(data||[]).filter(v=>v.side==='b').length;
      if ((data||[]).length === participants.length && participants.length && a !== b) {
        $('champion').classList.remove('hidden'); $('champion').innerHTML = `🏆 CAMPEÃ: ${esc((a>b?final.track_a:final.track_b)?.track || '')}`;
      } else $('champion').classList.add('hidden');
    }
  }
  async function join() {
    nickname = $('nickname').value.trim();
    if (!nickname) { say('Digite seu nome ou apelido.'); return; }
    if (!ready || !window.supabase) { say('Configuração Supabase ausente. Confira config.js.'); return; }
    $('join').disabled = true;
    try {
      db = window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
      const { error } = await db.from('participants').upsert({voter_id:voterId,nickname},{onConflict:'voter_id',ignoreDuplicates:true});
      if (error) throw error;
      await load(); $('setup').classList.add('hidden'); $('game').classList.remove('hidden'); say(`Bem-vindo(a), ${nickname}! Vote em todos os confrontos.`);
      channel = db.channel('copa-musical-live')
        .on('postgres_changes',{event:'*',schema:'public',table:'votes'},async()=>{const m=currentMatches()[activeIndex];if(m)await refreshMatch(m);await renderBracket();})
        .on('postgres_changes',{event:'*',schema:'public',table:'matches'},load)
        .on('postgres_changes',{event:'*',schema:'public',table:'participants'},load)
        .subscribe();
    } catch(e) { say(`Erro de conexão: ${e.message}`); $('join').disabled = false; }
  }
  async function advance() {
    const { data, error } = await db.rpc('advance_copa_round',{p_round:activeRound});
    if (error) { say(error.message); return; }
    say(data || 'Próxima fase criada!'); activeRound = Math.min(activeRound+1,4); activeIndex=0; await load(); await renderMatch();
  }
  $('join').addEventListener('click',join);
  $('nickname').addEventListener('keydown',e=>{if(e.key==='Enter')join();});
  $('duel').addEventListener('click',e=>{const b=e.target.closest('.vote-btn');if(b)vote(b.dataset.side);});
  $('back').addEventListener('click',async()=>{activeIndex=Math.max(0,activeIndex-1);await renderMatch();});
  $('forward').addEventListener('click',async()=>{activeIndex=Math.min(currentMatches().length-1,activeIndex+1);await renderMatch();});
  $('advance-round').addEventListener('click',advance);
  if (!ready) say('Configuração pendente: confira config.js.');
})();
