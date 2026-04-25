import {
  auth,
  db,
  onAuthStateChanged,
  signOut,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  onSnapshot
} from "./firebase.js";

const freightForm = document.getElementById("freightForm");
const formMessage = document.getElementById("formMessage");
const freightsList = document.getElementById("freightsList");
const driversList = document.getElementById("driversList");
const statusFilter = document.getElementById("statusFilter");
const logoutBtn = document.getElementById("logoutBtn");

const openFreights = document.getElementById("openFreights");
const applicationsCount = document.getElementById("applicationsCount");
const driversCount = document.getElementById("driversCount");
const vehiclesCount = document.getElementById("vehiclesCount");

let currentUser = null;
let allFreights = [];
let allApplications = [];
let allDrivers = [];
let unsubscribeFreights = null;
let unsubscribeApplications = null;

function showMessage(text, type = "success") {
  formMessage.textContent = text;
  formMessage.className = `message ${type}`;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function badgeClass(status) {
  if (status === "aberto") return "badge open";
  if (status === "em_andamento") return "badge progress";
  if (status === "finalizado") return "badge closed";
  return "badge";
}

async function protectPage(user) {
  if (!user) {
    window.location.href = "login.html";
    return false;
  }

  const userSnap = await getDoc(doc(db, "usuarios", user.uid));
  if (!userSnap.exists() || userSnap.data().role !== "gestor") {
    window.location.href = "login.html";
    return false;
  }

  currentUser = user;
  return true;
}

freightForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("Publicando frete...");

  const payload = {
    origin: document.getElementById("origin").value.trim(),
    destination: document.getElementById("destination").value.trim(),
    cargoType: document.getElementById("cargoType").value.trim(),
    weight: Number(document.getElementById("weight").value),
    price: Number(document.getElementById("price").value),
    deadline: document.getElementById("deadline").value,
    vehicleType: document.getElementById("vehicleType").value,
    description: document.getElementById("description").value.trim(),
    status: "aberto",
    createdBy: currentUser.uid,
    createdAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, "fretes"), payload);
    freightForm.reset();
    showMessage("Frete publicado com sucesso!", "success");
  } catch (error) {
    showMessage(`Erro ao publicar: ${error.message}`, "error");
  }
});

function renderFreights() {
  const filter = statusFilter.value;
  const freights = filter === "todos" ? allFreights : allFreights.filter(item => item.status === filter);

  openFreights.textContent = allFreights.filter(item => item.status === "aberto").length;
  applicationsCount.textContent = allApplications.length;

  if (!freights.length) {
    freightsList.innerHTML = `<p class="empty">Nenhum frete encontrado.</p>`;
    return;
  }

  freightsList.innerHTML = freights.map(freight => {
    const applications = allApplications.filter(app => app.freightId === freight.id);
    const applicationsHtml = applications.length
      ? applications.map(app => `
        <div class="item">
          <p><strong>${app.driverName || "Caminhoneiro"}</strong> - ${app.driverCity || "Cidade não informada"}</p>
          <p>Status da candidatura: <strong>${app.status}</strong></p>
          <div class="actions">
            <button class="success" data-action="approve" data-app="${app.id}" data-freight="${freight.id}" data-driver="${app.driverId}">Aprovar</button>
            <button class="danger" data-action="reject" data-app="${app.id}">Recusar</button>
          </div>
        </div>`).join("")
      : `<p class="empty">Sem candidaturas ainda.</p>`;

    return `
      <article class="item">
        <div class="item-header">
          <div>
            <h3>${freight.origin} → ${freight.destination}</h3>
            <p>${freight.cargoType} • ${freight.vehicleType} • ${freight.weight} kg</p>
          </div>
          <span class="${badgeClass(freight.status)}">${freight.status}</span>
        </div>
        <p><strong>${formatCurrency(freight.price)}</strong> • Entrega até ${freight.deadline}</p>
        <p>${freight.description || "Sem observações."}</p>
        <div class="actions">
          <button class="secondary" data-action="progress" data-id="${freight.id}">Marcar em andamento</button>
          <button class="success" data-action="finish" data-id="${freight.id}">Finalizar</button>
        </div>
        <h4>Candidaturas</h4>
        ${applicationsHtml}
      </article>`;
  }).join("");
}

freightsList?.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const action = button.dataset.action;

  if (action === "progress") {
    await updateDoc(doc(db, "fretes", button.dataset.id), { status: "em_andamento" });
  }

  if (action === "finish") {
    await updateDoc(doc(db, "fretes", button.dataset.id), { status: "finalizado" });
  }

  if (action === "approve") {
    await updateDoc(doc(db, "candidaturas", button.dataset.app), { status: "aprovada", updatedAt: serverTimestamp() });
    await updateDoc(doc(db, "fretes", button.dataset.freight), {
      status: "em_andamento",
      selectedDriverId: button.dataset.driver,
      updatedAt: serverTimestamp()
    });
  }

  if (action === "reject") {
    await updateDoc(doc(db, "candidaturas", button.dataset.app), { status: "recusada", updatedAt: serverTimestamp() });
  }
});

statusFilter?.addEventListener("change", renderFreights);

async function renderDrivers() {
  const driversSnap = await getDocs(query(collection(db, "caminhoneiros"), orderBy("createdAt", "desc")));
  allDrivers = driversSnap.docs.map(item => ({ id: item.id, ...item.data() }));
  driversCount.textContent = allDrivers.length;

  let totalVehicles = 0;
  const html = [];

  for (const driver of allDrivers) {
    const vehiclesSnap = await getDocs(collection(db, "caminhoneiros", driver.id, "veiculos"));
    const vehicles = vehiclesSnap.docs.map(vehicle => vehicle.data());
    totalVehicles += vehicles.length;

    html.push(`
      <article class="item">
        <div class="item-header">
          <div>
            <h3>${driver.name}</h3>
            <p>${driver.city} • ${driver.phone} • CNH ${driver.cnh}</p>
          </div>
          <span class="badge">${vehicles.length} veículo(s)</span>
        </div>
        <p>${vehicles.map(v => `${v.type} ${v.model} - ${v.plate}`).join(" | ") || "Nenhum veículo cadastrado."}</p>
      </article>`);
  }

  vehiclesCount.textContent = totalVehicles;
  driversList.innerHTML = html.join("") || `<p class="empty">Nenhum caminhoneiro cadastrado.</p>`;
}

function listenData() {
  unsubscribeFreights = onSnapshot(query(collection(db, "fretes"), orderBy("createdAt", "desc")), snapshot => {
    allFreights = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderFreights();
  });

  unsubscribeApplications = onSnapshot(query(collection(db, "candidaturas"), orderBy("createdAt", "desc")), snapshot => {
    allApplications = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderFreights();
  });

  renderDrivers();
}

logoutBtn?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});

onAuthStateChanged(auth, async user => {
  const ok = await protectPage(user);
  if (ok) listenData();
});

window.addEventListener("beforeunload", () => {
  unsubscribeFreights?.();
  unsubscribeApplications?.();
});
