// script.js - lógica para propuestas y votos con Firestore

const proposalForm = document.getElementById('proposal-form');
const proposalsList = document.getElementById('proposals-list');
const voterNameInput = document.getElementById('voter-name');
const winnerEl = document.getElementById('winner');

const proposalsCol = db.collection('proposals'); // collection: proposals
const votesCol = db.collection('votes'); // collection: votes

// Añadir propuesta
proposalForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const proposer = document.getElementById('proposer').value.trim();
  const dish = document.getElementById('dish').value.trim();
  const description = document.getElementById('description').value.trim();
  if(!proposer || !dish) return alert('Escribe tu nombre y el platillo.');

  // crear documento con timestamp y votes = 0
  await proposalsCol.add({
    proposer, dish, description, createdAt: firebase.firestore.FieldValue.serverTimestamp(), votes: 0
  });
  proposalForm.reset();
});

// Renderizar lista y escuchar cambios en tiempo real
proposalsCol.orderBy('votes','desc').onSnapshot(async snapshot => {
  proposalsList.innerHTML = '';
  if(snapshot.empty){
    proposalsList.innerHTML = '<li>No hay propuestas aún.</li>';
    winnerEl.textContent = 'Aún no hay propuestas.';
    return;
  }

  let best = null;
  snapshot.forEach(doc => {
    const data = doc.data();
    const id = doc.id;
    // construye elemento
    const li = document.createElement('li');
    li.className = 'proposal';
    li.innerHTML = `
      <div class="info">
        <h3>${escapeHtml(data.dish)} <small>— propuesto por ${escapeHtml(data.proposer)}</small></h3>
        <small>${escapeHtml(data.description || '')}</small>
        <div class="vote-count">Votos: <strong>${data.votes || 0}</strong></div>
      </div>
      <div class="actions">
        <button class="vote-btn" data-id="${id}">Votar</button>
      </div>
    `;
    proposalsList.appendChild(li);

    // track ganador
    if(!best || (data.votes || 0) > (best.votes || 0)) best = { id, ...data };
  });

  // asigna listeners de voto
  document.querySelectorAll('.vote-btn').forEach(btn => {
    btn.onclick = () => handleVote(btn.dataset.id);
  });

  if(best) {
    winnerEl.textContent = `${best.dish} — propuesto por ${best.proposer} (${best.votes || 0} votos)`;
  } else {
    winnerEl.textContent = 'Aún no hay propuestas.';
  }
});

// Manejo de voto: registra voto con voterName y proposalId; impide votar varias veces la misma propuesta con el mismo nombre
async function handleVote(proposalId) {
  const voterName = (voterNameInput.value || '').trim();
  if(!voterName) return alert('Escribe tu nombre en el campo "Tu nombre para votar" antes de votar.');

  // Verificar si ya existe un voto de este nombre para esta propuesta
  const existing = await votesCol
    .where('proposalId','==',proposalId)
    .where('voterName','==',voterName)
    .get();

  if(!existing.empty) {
    return alert('Ya votaste por esta propuesta con ese nombre.');
  }

  // Agregar voto y actualizar contador en transacción
  const voteRef = votesCol.doc();
  const proposalRef = proposalsCol.doc(proposalId);

  await db.runTransaction(async (tx) => {
    const doc = await tx.get(proposalRef);
    if(!doc.exists) throw new Error('La propuesta ya no existe.');
    const currentVotes = doc.data().votes || 0;
    tx.update(proposalRef, { votes: currentVotes + 1 });
    tx.set(voteRef, {
      proposalId, voterName, createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  });
}

// helper: evita inyección simple (mostrar texto seguro)
function escapeHtml(str){
  if(!str) return '';
  return str.replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]; });
}