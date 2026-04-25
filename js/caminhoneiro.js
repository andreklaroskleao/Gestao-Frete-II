import {
  auth,
  db,
  onAuthStateChanged,
  signOut,
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  onSnapshot
} from "./firebase.js";

const logoutBtn = document.getElementById("logoutBtn");
const welcomeTitle = document.getElementById("welcomeTitle");
const vehicleForm = document.getElementById("vehicleForm");
const vehicleMessage = document.getElementById("vehicleMessage");
const vehiclesList = document.getElementById("vehiclesList");
const availableFreightsList = document.getElementById("availableFreightsList");
const myApplicationsList = document.getElementById("myApplicationsList");
const freightSearch = document.getElementById("freightSearch");

const myVehiclesCount = document.getElementById("myVehiclesCount");
const availableFreightsCount = document.getElementById("availableFreightsCount");
const myApplicationsCount = document.getElementById("myApplicationsCount");

let currentUser = null;
let driverProfile = null;
let myVehicles = [];
let availableFreights = [];
let myApplications = [];
let unsubscribeVehicles = null;
let unsubscribeFreights = null;
let unsubscribeApplications = null;

function showVehicleMessage(text, type = "success") {
  vehicleMessage.textContent = text;
  vehicleMessage.className = `message ${type}`;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

async function protectPage(user) {
  if (!user) {
    window.location.href = "login.html";
    return false;
  }

  const userSnap = await getDoc(doc(db, "usuarios", user.uid));
  if (!userSnap.exists() || userSnap.data().role !== "caminhoneiro") {
    window.location.href = "login.html";
    return false;
  }

  currentUser = user;
  driverProfile = userSnap.data();
  welcomeTitle.textContent = `Olá, ${driverProfile.name}`;
  return true;
}

vehicleForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showVehicleMessage("Salvando veículo...");

  const vehicle = {
    plate: document.getElementById("plate").value.trim().toUpperCase(),
    model: document.getElementById("model").value.trim(),
    year: Number(document.getElementById("year").value),
    type: document.getElementById("type").value,
    capacity: Number(document.getElementById("capacity").value),
    active: true,
    createdAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, "caminhoneiros", currentUser.uid, "veiculos"), vehicle);
    vehicleForm.reset();
    showVehicleMessage("Veículo adicionado com sucesso!", "success");
  } catch (error) {
    showVehicleMessage(`Erro ao salvar: ${error.message}`, "error");
  }
});

function renderVehicles() {
  myVehiclesCount.textContent = myVehicles.length;

  if (!myVehicles.length) {
    vehiclesList.innerHTML = `<p class="empty">Cadastre seu primeiro veículo para se candidatar aos fretes.</p>`;
    return;
  }

  vehiclesList.innerHTML = myVehicles.map(vehicle => `
    <article class="item">
      <div class="item-header">
        <div>
          <h3>${vehicle.type} ${vehicle.model}</h3>
          <p>Placa ${vehicle.plate} • ${vehicle.year} • ${vehicle.capacity} kg</p>
        </div>
        <span class="badge open">ativo</span>
      </div>
    </article>`).join("");
}

function renderAvailableFreights() {
  const term = freightSearch.value.trim().toLowerCase();
  const freights = availableFreights.filter(freight => {
    const haystack = `${freight.origin} ${freight.destination} ${freight.cargoType} ${freight.vehicleType}`.toLowerCase();
    return haystack.includes(term);
  });

  availableFreightsCount.textContent = availableFreights.length;

  if (!freights.length) {
    availableFreightsList.innerHTML = `<p class="empty">Nenhum frete aberto encontrado.</p>`;
    return;
  }

  availableFreightsList.innerHTML = freights.map(freight => {
    const alreadyApplied = myApplications.some(app => app.freightId === freight.id);
    return `
      <article class="item">
        <div class="item-header">
          <div>
            <h3>${freight.origin} → ${freight.destination}</h3>
            <p>${freight.cargoType} • ${freight.vehicleType} • ${freight.weight} kg</p>
          </div>
          <span class="badge open">${freight.status}</span>
        </div>
        <p><strong>${formatCurrency(freight.price)}</strong> • Entrega até ${freight.deadline}</p>
        <p>${freight.description || "Sem observações."}</p>
        <div class="actions">
          <button data-action="apply" data-id="${freight.id}" ${alreadyApplied || !myVehicles.length ? "disabled" : ""}>
            ${alreadyApplied ? "Candidatura enviada" : myVehicles.length ? "Candidatar-se" : "Cadastre um veículo"}
          </button>
        </div>
      </article>`;
  }).join("");
}

availableFreightsList?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action='apply']");
  if (!button || button.disabled) return;

  const freightId = button.dataset.id;
  const freight = availableFreights.find(item => item.id === freightId);
  if (!freight) return;

  button.disabled = true;
  button.textContent = "Enviando...";

  await setDoc(doc(db, "candidaturas", `${freightId}_${currentUser.uid}`), {
    freightId,
    driverId: currentUser.uid,
    driverName: driverProfile.name,
    driverCity: driverProfile.city,
    freightRoute: `${freight.origin} → ${freight.destination}`,
    status: "pendente",
    createdAt: serverTimestamp()
  });
});

function renderMyApplications() {
  myApplicationsCount.textContent = myApplications.length;

  if (!myApplications.length) {
    myApplicationsList.innerHTML = `<p class="empty">Você ainda não se candidatou a nenhum frete.</p>`;
    return;
  }

  myApplicationsList.innerHTML = myApplications.map(app => `
    <article class="item">
      <div class="item-header">
        <div>
          <h3>${app.freightRoute || "Frete"}</h3>
          <p>Candidatura enviada para análise do gestor.</p>
        </div>
        <span class="badge">${app.status}</span>
      </div>
    </article>`).join("");
}

function listenData() {
  unsubscribeVehicles = onSnapshot(collection(db, "caminhoneiros", currentUser.uid, "veiculos"), snapshot => {
    myVehicles = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderVehicles();
    renderAvailableFreights();
  });

  unsubscribeFreights = onSnapshot(query(collection(db, "fretes"), where("status", "==", "aberto"), orderBy("createdAt", "desc")), snapshot => {
    availableFreights = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderAvailableFreights();
  });

  unsubscribeApplications = onSnapshot(query(collection(db, "candidaturas"), where("driverId", "==", currentUser.uid)), snapshot => {
    myApplications = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderMyApplications();
    renderAvailableFreights();
  });
}

freightSearch?.addEventListener("input", renderAvailableFreights);

logoutBtn?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});

onAuthStateChanged(auth, async user => {
  const ok = await protectPage(user);
  if (ok) listenData();
});

window.addEventListener("beforeunload", () => {
  unsubscribeVehicles?.();
  unsubscribeFreights?.();
  unsubscribeApplications?.();
});
