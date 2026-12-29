import { EstudioService } from "./models.js";

// Validación de PIN de acceso rápido
const PIN_ADMIN = "coty2026";
if (!sessionStorage.getItem("lashes_admin_ok")) {
    const ingresado = prompt("Ingresá la clave de administración de Lashes Coty:");
    if (ingresado !== PIN_ADMIN) {
        alert("Clave incorrecta.");
        window.location.href = "index.html";
    } else {
        sessionStorage.setItem("lashes_admin_ok", "true");
    }
}

const estudio = new EstudioService();

// --- NAVEGACIÓN POR PESTAÑAS ---
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(btn.dataset.tab).classList.add("active");
    });
});

// ==========================================
// 1. GESTIÓN DE TURNOS EN TIEMPO REAL
// ==========================================
const inputFechaAdmin = document.getElementById("admin-fecha");
const selectFiltroEstado = document.getElementById("admin-filtro-estado");
const listaTurnos = document.getElementById("lista-turnos");
const contadorTurnos = document.getElementById("contador-turnos");
let desuscribirTurnos = null;
let todosLosTurnosFuturos = [];

function obtenerHoyLocalISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function renderizarTurnosFiltrados() {
    const estadoSel = selectFiltroEstado?.value || "TODOS";
    const fechaSel = inputFechaAdmin?.value || "";

    const filtrados = todosLosTurnosFuturos
        .filter(t => {
            const estadoTurno = (t.estado || "").toUpperCase();
            if (estadoSel === "CONFIRMADO" && estadoTurno !== "CONFIRMADO") return false;
            if (estadoSel === "PENDIENTE" && estadoTurno === "CONFIRMADO") return false;
            if (fechaSel && t.fecha !== fechaSel) return false;
            return true;
        })
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio - b.horaInicio);

    contadorTurnos.textContent = `${filtrados.length} ${filtrados.length === 1 ? 'turno' : 'turnos'}`;
    listaTurnos.innerHTML = "";

    if (filtrados.length === 0) {
        listaTurnos.innerHTML = `<p class="hint">No hay turnos que coincidan con el filtro.</p>`;
        return;
    }

    filtrados.forEach(t => {
        const item = document.createElement("div");
        item.className = "appointment-item";
        const fechaTxt = t.fecha.split("-").reverse().join("/");
        const inicioTxt = EstudioService.formatearHora(t.horaInicio);
        const finTxt = EstudioService.formatearHora(t.horaFin);
        const esConfirmado = t.estado === "CONFIRMADO";
        const etiquetaTipo = t.tipoTarifa === "SERVIS" ? " (Servis)" : (t.tipoTarifa === "COLOCACION" ? " (1ra vez)" : "");

        item.innerHTML = `
            <div class="appointment-info">
                <strong>${fechaTxt} · ${inicioTxt} - ${finTxt} | ${t.clienteNombre}</strong>
                <span>${t.servicioNombre}${etiquetaTipo} • $${Number(t.precioTotal).toLocaleString('es-AR')}</span>
                <span>Tel: ${t.clienteTelefono}</span>
                <span class="status-pill ${esConfirmado ? 'status-confirmed' : 'status-pending'}">
                    ${esConfirmado ? 'Seña Confirmada ($' + Number(t.seniaMonto).toLocaleString('es-AR') + ')' : 'Pendiente de Seña'}
                </span>
            </div>
            <div class="item-actions">
                ${!esConfirmado ? `<button type="button" class="btn-confirm-deposit">Aprobar Seña</button>` : ''}
                ${esConfirmado ? `<button type="button" class="btn-olive btn-remind" style="font-size:0.78rem; padding:0.35rem 0.6rem;">📲 Recordar</button>` : ''}
                <button type="button" class="btn-sm btn-reprog" style="font-size:0.78rem; padding:0.35rem 0.6rem;">🕒 Mover</button>
                <button type="button" class="btn-cancel">Cancelar</button>
            </div>
        `;

        if (!esConfirmado) {
            item.querySelector(".btn-confirm-deposit").addEventListener("click", async () => {
                await estudio.confirmarSenia(t.id);
            });
        }
        if (esConfirmado) {
            item.querySelector(".btn-remind").addEventListener("click", () => enviarRecordatorioWhatsApp(t));
        }
        item.querySelector(".btn-reprog").addEventListener("click", () => abrirModalReprogramar(t));
        item.querySelector(".btn-cancel").addEventListener("click", async () => {
            if (confirm(`¿Cancelar el turno de ${t.clienteNombre}? El horario quedará libre nuevamente.`)) {
                await estudio.eliminarTurno(t.id);
            }
        });

        listaTurnos.appendChild(item);
    });
}

function suscribirTurnosFecha() {
    if (desuscribirTurnos) desuscribirTurnos();
    const hoyISO = obtenerHoyLocalISO();
    desuscribirTurnos = estudio.escucharTurnosFuturos(hoyISO, (turnos) => {
        todosLosTurnosFuturos = turnos;
        renderizarTurnosFiltrados();
    });
}

selectFiltroEstado?.addEventListener("change", renderizarTurnosFiltrados);
inputFechaAdmin?.addEventListener("change", renderizarTurnosFiltrados);
document.getElementById("btn-limpiar-filtro-fecha")?.addEventListener("click", () => {
    inputFechaAdmin.value = "";
    renderizarTurnosFiltrados();
});

// ==========================================
// 2. GESTIÓN DE SERVICIOS Y PRECIOS
// ==========================================
const formServicio = document.getElementById("form-servicio");
const listaServiciosAdmin = document.getElementById("lista-servicios-admin");
const btnCancelarEdicionSrv = document.getElementById("btn-cancelar-edicion-srv");

async function cargarServiciosAdmin() {
    await estudio.inicializarCatalogoBaseSiVacio();
    const servicios = await estudio.obtenerServicios(false);
    listaServiciosAdmin.innerHTML = "";

    servicios.forEach(srv => {
        const div = document.createElement("div");
        div.className = "admin-list-item";
        const textoPrecios = srv.precioServis
            ? `Colocación: $${Number(srv.precioNormal).toLocaleString('es-AR')} | Servis: $${Number(srv.precioServis).toLocaleString('es-AR')}`
            : `Precio: $${Number(srv.precioNormal).toLocaleString('es-AR')}`;

        div.innerHTML = `
            <div>
                <strong>${srv.nombre}</strong> <small>(${srv.categoria} • ${srv.duracionMinutos} min)</small><br>
                <span style="font-size:0.85rem; color:var(--muted);">${textoPrecios}</span>
            </div>
            <div style="display:flex; gap:0.3rem;">
                <button class="btn-sm btn-edit-srv">Editar</button>
                <button class="btn-cancel btn-del-srv">Borrar</button>
            </div>
        `;

        div.querySelector(".btn-edit-srv").addEventListener("click", () => {
            document.getElementById("srv-id").value = srv.id;
            document.getElementById("srv-nombre").value = srv.nombre;
            document.getElementById("srv-categoria").value = srv.categoria;
            document.getElementById("srv-duracion").value = srv.duracionMinutos;
            document.getElementById("srv-precio-normal").value = srv.precioNormal;
            document.getElementById("srv-precio-servis").value = srv.precioServis || "";
            document.getElementById("srv-descripcion").value = srv.descripcion || "";
            document.getElementById("form-servicio-titulo").textContent = "Editando: " + srv.nombre;
            btnCancelarEdicionSrv.style.display = "block";
            formServicio.scrollIntoView({ behavior: "smooth" });
        });

        div.querySelector(".btn-del-srv").addEventListener("click", async () => {
            if (confirm(`¿Eliminar "${srv.nombre}" del catálogo?`)) {
                await estudio.eliminarServicio(srv.id);
                await cargarServiciosAdmin();
            }
        });

        listaServiciosAdmin.appendChild(div);
    });
}

btnCancelarEdicionSrv.addEventListener("click", () => {
    formServicio.reset();
    document.getElementById("srv-id").value = "";
    document.getElementById("form-servicio-titulo").textContent = "Agregar / Editar Servicio";
    btnCancelarEdicionSrv.style.display = "none";
});

formServicio.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("srv-id").value || null;
    const precioServisVal = document.getElementById("srv-precio-servis").value;

    const data = {
        nombre: document.getElementById("srv-nombre").value.trim(),
        categoria: document.getElementById("srv-categoria").value,
        duracionMinutos: parseInt(document.getElementById("srv-duracion").value),
        precioNormal: parseInt(document.getElementById("srv-precio-normal").value),
        precioServis: precioServisVal ? parseInt(precioServisVal) : null,
        descripcion: document.getElementById("srv-descripcion").value.trim()
    };

    await estudio.guardarServicio(data, id);
    btnCancelarEdicionSrv.click();
    await cargarServiciosAdmin();
    alert("Servicio guardado correctamente.");
});
function comprimirImagenABase64(file, maxAncho = 600, calidad = 0.8) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, maxAncho / img.width);
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/webp", calidad));
            };
            img.onerror = reject;
            img.src = event.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// ==========================================
// 3. GESTIÓN DE PRODUCTOS
// ==========================================
const formProducto = document.getElementById("form-producto");
const listaProductosAdmin = document.getElementById("lista-productos-admin");
const btnCancelarEdicionProd = document.getElementById("btn-cancelar-edicion-prod");
const checkConsultarWp = document.getElementById("prod-consultar-wp");
const inputProdPrecio = document.getElementById("prod-precio");

checkConsultarWp?.addEventListener("change", () => {
    inputProdPrecio.disabled = checkConsultarWp.checked;
    if (checkConsultarWp.checked) inputProdPrecio.value = "";
});

async function cargarProductosAdmin() {
    const productos = await estudio.obtenerProductos();
    listaProductosAdmin.innerHTML = productos.length === 0 ? `<p class="hint">Todavía no cargaste items.</p>` : "";

    productos.forEach(p => {
        const div = document.createElement("div");
        div.className = "admin-list-item";
        const precioTxt = p.consultarPrecio || !p.precio
            ? "Consultar por WhatsApp"
            : `$${Number(p.precio).toLocaleString('es-AR')}`;
        const tipoBadge = p.tipo === "CURSO" ? "🎓 Curso" : (p.tipo === "GIFTCARD" ? "🎁 Gift Card" : "🛍️ Producto");

        div.innerHTML = `
            <div>
                <small style="color:var(--muted);">${tipoBadge} · ${p.marca}</small><br>
                <strong>${p.nombre}</strong> — ${precioTxt}
            </div>
            <div style="display:flex; gap:0.3rem;">
                <button type="button" class="btn-sm btn-edit-prod">Editar</button>
                <button type="button" class="btn-cancel btn-del-prod">Eliminar</button>
            </div>
        `;

        div.querySelector(".btn-edit-prod").addEventListener("click", () => {
            document.getElementById("prod-id").value = p.id;
            document.getElementById("prod-tipo").value = p.tipo || "PRODUCTO";
            document.getElementById("prod-marca").value = p.marca || "";
            document.getElementById("prod-nombre").value = p.nombre || "";
            document.getElementById("prod-imagen-actual").value = p.imagenUrl || "";
            const sinPrecio = Boolean(p.consultarPrecio || !p.precio);
            checkConsultarWp.checked = sinPrecio;
            inputProdPrecio.disabled = sinPrecio;
            inputProdPrecio.value = sinPrecio ? "" : p.precio;
            document.getElementById("form-producto-titulo").textContent = "Editando: " + p.nombre;
            btnCancelarEdicionProd.style.display = "block";
            formProducto.scrollIntoView({ behavior: "smooth" });
        });

        div.querySelector(".btn-del-prod").addEventListener("click", async () => {
            if (confirm(`¿Eliminar "${p.nombre}"?`)) {
                await estudio.eliminarProducto(p.id);
                await cargarProductosAdmin();
            }
        });
        listaProductosAdmin.appendChild(div);
    });
}

btnCancelarEdicionProd?.addEventListener("click", () => {
    formProducto.reset();
    document.getElementById("prod-id").value = "";
    document.getElementById("prod-imagen-actual").value = "";
    inputProdPrecio.disabled = false;
    document.getElementById("form-producto-titulo").textContent = "Agregar / Editar Producto, Curso o Gift Card";
    btnCancelarEdicionProd.style.display = "none";
});

formProducto.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("prod-id").value || null;
    const fileInput = document.getElementById("prod-imagen-file");
    let imagenUrl = document.getElementById("prod-imagen-actual").value || "";

    if (fileInput.files && fileInput.files[0]) {
        imagenUrl = await comprimirImagenABase64(fileInput.files[0], 500, 0.8);
    }

    const consultarPrecio = checkConsultarWp.checked;
    await estudio.guardarProducto({
        tipo: document.getElementById("prod-tipo").value,
        marca: document.getElementById("prod-marca").value.trim(),
        nombre: document.getElementById("prod-nombre").value.trim(),
        consultarPrecio,
        precio: consultarPrecio ? null : parseInt(inputProdPrecio.value) || 0,
        imagenUrl
    }, id);

    btnCancelarEdicionProd.click();
    await cargarProductosAdmin();
    alert("Guardado correctamente.");
});

// ==========================================
// 4. HORARIOS, CONFIGURACIÓN Y BLOQUEOS
// ==========================================
const diasNombres = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const horariosContainer = document.getElementById("horarios-semana-container");

function minutosATimeInput(mins) {
    return EstudioService.formatearHora(mins);
}
function timeInputAMinutos(str) {
    const [h, m] = str.split(":").map(Number);
    return h * 60 + m;
}

// --- SUBIDA Y COMPRESIÓN DE LOGO ---
function procesarYGuardarLogo(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = async () => {
                const canvas = document.createElement("canvas");
                const size = 250;
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext("2d");

                const minSide = Math.min(img.width, img.height);
                const sx = (img.width - minSide) / 2;
                const sy = (img.height - minSide) / 2;
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

                const logoBase64 = canvas.toDataURL("image/webp", 0.85);
                await estudio.guardarConfiguracion({ logoUrl: logoBase64 });
                resolve(logoBase64);
            };
            img.onerror = reject;
            img.src = event.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

document.getElementById("cfg-logo-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
        const nuevoLogo = await procesarYGuardarLogo(file);
        document.getElementById("admin-logo-preview").src = nuevoLogo;
        alert("Logo actualizado correctamente.");
    } catch {
        alert("No se pudo procesar la imagen. Probá con otro archivo.");
    }
});

// --- CARGA Y GUARDADO DE CONFIGURACIÓN ---
async function cargarConfiguracionYBloqueos() {
    const cfg = await estudio.obtenerConfiguracion();

    if (cfg.logoUrl) {
        document.getElementById("admin-logo-preview").src = cfg.logoUrl;
    }

    document.getElementById("cfg-senia").value = cfg.montoSeniaFija;
    document.getElementById("cfg-recargo").value = cfg.recargoTransferencia;
    document.getElementById("cfg-alias").value = cfg.aliasBancario;
    document.getElementById("cfg-whatsapp").value = cfg.whatsappNumero;
    document.getElementById("cfg-fecha-maxima").value = cfg.fechaMaximaReserva || "";

    horariosContainer.innerHTML = "";
    for (let d = 0; d < 7; d++) {
        const regla = cfg.horariosSemana[d];
        const row = document.createElement("div");
        row.className = "day-row";
        row.innerHTML = `
            <label style="margin:0; display:flex; align-items:center; gap:0.4rem;">
                <input type="checkbox" id="dia-abierto-${d}" ${regla.abierto ? "checked" : ""}> ${diasNombres[d]}
            </label>
            <input type="time" id="dia-apertura-${d}" value="${minutosATimeInput(regla.apertura)}">
            <input type="time" id="dia-cierre-${d}" value="${minutosATimeInput(regla.cierre)}">
        `;
        horariosContainer.appendChild(row);
    }

    renderizarAjustesHorarios(cfg);
    await cargarBloqueosAdmin();
}

async function guardarConfiguracionCompleta() {
    const horariosSemana = {};
    for (let d = 0; d < 7; d++) {
        horariosSemana[d] = {
            abierto: document.getElementById(`dia-abierto-${d}`).checked,
            apertura: timeInputAMinutos(document.getElementById(`dia-apertura-${d}`).value),
            cierre: timeInputAMinutos(document.getElementById(`dia-cierre-${d}`).value)
        };
    }

    await estudio.guardarConfiguracion({
        montoSeniaFija: parseInt(document.getElementById("cfg-senia").value),
        recargoTransferencia: parseInt(document.getElementById("cfg-recargo").value),
        aliasBancario: document.getElementById("cfg-alias").value.trim(),
        whatsappNumero: document.getElementById("cfg-whatsapp").value.trim(),
        fechaMaximaReserva: document.getElementById("cfg-fecha-maxima").value || "",
        descanso: { activo: false, inicio: 780, fin: 840 }, // Lo dejamos desactivado para que no interfiera
        horariosSemana,
        horariosInicioExcluidos
    });

    alert("Cambios guardados correctamente.");
}

document.getElementById("form-config").addEventListener("submit", async (e) => {
    e.preventDefault();
    await guardarConfiguracionCompleta();
});

document.getElementById("btn-guardar-horarios")?.addEventListener("click", async () => {
    const rawExcluidas = document.getElementById("cfg-horas-excluidas")?.value || "";
    const horariosInicioExcluidos = rawExcluidas
    .split(",")
    .map(s => s.trim())
    .filter(s => /^\d{1,2}:\d{2}$/.test(s))
    .map(timeInputAMinutos);
    await guardarConfiguracionCompleta();
});

// --- AJUSTE PUNTUAL DE HORARIOS (EXTRA / QUITADOS) ---
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function renderizarBloqueosRecurrentes(cfg) {
    const contenedor = document.getElementById("lista-bloqueos-recurrentes");
    if (!contenedor) return;

    const lista = cfg.bloqueosRecurrentes || [];
    if (lista.length === 0) {
        contenedor.innerHTML = `<p class="hint">No hay bloqueos recurrentes cargados.</p>`;
        return;
    }

    contenedor.innerHTML = "";
    lista.forEach((b, idx) => {
        const diasTxt = (b.dias || []).map(d => DIAS_CORTOS[d]).join(", ");
        const div = document.createElement("div");
        div.className = "admin-list-item";
        div.innerHTML = `
            <div>
                <strong>${b.nombre || "Bloqueo"}</strong> · ${minutosATimeInput(b.inicio)} a ${minutosATimeInput(b.fin)} hs<br>
                <small style="color:var(--muted);">${diasTxt}</small>
            </div>
            <button type="button" class="btn-cancel">Quitar</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            const actual = await estudio.obtenerConfiguracion();
            const nuevaLista = (actual.bloqueosRecurrentes || []).filter((_, i) => i !== idx);
            await estudio.guardarConfiguracion({ bloqueosRecurrentes: nuevaLista });
            renderizarBloqueosRecurrentes({ ...actual, bloqueosRecurrentes: nuevaLista });
        });
        contenedor.appendChild(div);
    });
}

document.getElementById("form-bloqueo-recurrente")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dias = [...document.querySelectorAll(".rec-dia:checked")].map(cb => Number(cb.value));
    if (dias.length === 0) return alert("Seleccioná al menos un día.");

    const inicio = timeInputAMinutos(document.getElementById("rec-inicio").value);
    const fin = timeInputAMinutos(document.getElementById("rec-fin").value);
    if (fin <= inicio) return alert("La hora 'Hasta' debe ser mayor que 'Desde'.");

    const cfg = await estudio.obtenerConfiguracion();
    const nuevo = {
        id: Date.now().toString(),
        nombre: document.getElementById("rec-nombre").value.trim() || "Bloqueo fijo",
        dias,
        inicio,
        fin
    };
    const bloqueosRecurrentes = [...(cfg.bloqueosRecurrentes || []), nuevo];
    await estudio.guardarConfiguracion({ bloqueosRecurrentes });
    e.target.reset();
    renderizarBloqueosRecurrentes({ ...cfg, bloqueosRecurrentes });
});

function renderizarAjustesHorarios(cfg) {

    renderizarBloqueosRecurrentes(cfg);
    const contenedor = document.getElementById("lista-ajustes-horarios");
    if (!contenedor) return;

    const extras = cfg.horariosExtra || {};
    const quitados = cfg.horariosQuitados || {};
    const items = [];

    Object.entries(extras).forEach(([fecha, horas]) => {
        horas.forEach(min => items.push({ tipo: "EXTRA", fecha, min }));
    });
    Object.entries(quitados).forEach(([fecha, horas]) => {
        horas.forEach(min => items.push({ tipo: "QUITADO", fecha, min }));
    });

    items.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.min - b.min);

    if (items.length === 0) {
        contenedor.innerHTML = `<p class="hint">No hay horarios puntuales agregados ni quitados.</p>`;
        return;
    }

    contenedor.innerHTML = "";
    items.forEach(item => {
        const fechaFormateada = item.fecha.split("-").reverse().join("/");
        const etiqueta = item.tipo === "EXTRA"
            ? `<span style="color:#2e6b34; font-weight:600;">+ Extra</span>`
            : `<span style="color:#b3261e; font-weight:600;">- Quitado</span>`;

        const div = document.createElement("div");
        div.className = "admin-list-item";
        div.innerHTML = `
            <div>${etiqueta} · <strong>${fechaFormateada}</strong> a las <strong>${minutosATimeInput(item.min)} hs</strong></div>
            <button type="button" class="btn-cancel">Borrar</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            await eliminarAjusteHorario(item.tipo, item.fecha, item.min);
        });
        contenedor.appendChild(div);    
    });

    const inputExcluidas = document.getElementById("cfg-horas-excluidas");
        if (inputExcluidas) {
            inputExcluidas.value = (cfg.horariosInicioExcluidos || []).map(minutosATimeInput).join(", ");
}
}

async function guardarAjusteHorario(tipo) {
    const fecha = document.getElementById("ajuste-fecha").value;
    const horaStr = document.getElementById("ajuste-hora").value;
    if (!fecha || !horaStr) return alert("Seleccioná fecha y hora.");

    const min = timeInputAMinutos(horaStr);
    const cfg = await estudio.obtenerConfiguracion();
    const horariosExtra = { ...(cfg.horariosExtra || {}) };
    const horariosQuitados = { ...(cfg.horariosQuitados || {}) };

    if (horariosExtra[fecha]) {
        horariosExtra[fecha] = horariosExtra[fecha].filter(h => h !== min);
    }
    if (horariosQuitados[fecha]) {
        horariosQuitados[fecha] = horariosQuitados[fecha].filter(h => h !== min);
    }

    if (tipo === "EXTRA") {
        horariosExtra[fecha] = [...(horariosExtra[fecha] || []), min];
    } else {
        horariosQuitados[fecha] = [...(horariosQuitados[fecha] || []), min];
    }

    await estudio.guardarConfiguracion({ horariosExtra, horariosQuitados });
    const cfgActualizada = await estudio.obtenerConfiguracion();
    renderizarAjustesHorarios(cfgActualizada);
    document.getElementById("ajuste-hora").value = "";
}

async function eliminarAjusteHorario(tipo, fecha, min) {
    const cfg = await estudio.obtenerConfiguracion();
    const horariosExtra = { ...(cfg.horariosExtra || {}) };
    const horariosQuitados = { ...(cfg.horariosQuitados || {}) };
    const mapa = tipo === "EXTRA" ? horariosExtra : horariosQuitados;

    if (mapa[fecha]) {
        mapa[fecha] = mapa[fecha].filter(h => h !== min);
        if (mapa[fecha].length === 0) delete mapa[fecha];
    }

    await estudio.guardarConfiguracion({ horariosExtra, horariosQuitados });
    const cfgActualizada = await estudio.obtenerConfiguracion();
    renderizarAjustesHorarios(cfgActualizada);
}

document.getElementById("btn-agregar-hora")?.addEventListener("click", () => guardarAjusteHorario("EXTRA"));
document.getElementById("btn-quitar-hora")?.addEventListener("click", () => guardarAjusteHorario("QUITADO"));

async function cargarBloqueosAdmin() {
    const lista = document.getElementById("lista-bloqueos-admin");
    const especiales = await estudio.obtenerTodasLasFechasEspeciales();
    lista.innerHTML = especiales.length === 0 ? `<p class="hint">No hay fechas especiales cargadas.</p>` : "";

    especiales.forEach(b => {
        const div = document.createElement("div");
        div.className = "admin-list-item";
        const etiqueta = b.tipo === "FERIADO" ? "🎉 Feriado (+Recargo)" : "🚫 Cerrado";
        div.innerHTML = `
            <div><strong>${b.fecha}</strong> • ${etiqueta}<br><small>${b.motivo}</small></div>
            <button class="btn-cancel">Quitar</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            await estudio.eliminarFechaEspecial(b.id);
            await cargarBloqueosAdmin();
        });
        lista.appendChild(div);
    });
}

document.getElementById("form-bloqueo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fecha = document.getElementById("bloq-fecha").value;
    const tipo = document.getElementById("bloq-tipo").value;
    const motivo = document.getElementById("bloq-motivo").value.trim();
    await estudio.crearFechaEspecial(fecha, tipo, motivo);
    document.getElementById("form-bloqueo").reset();
    await cargarBloqueosAdmin();
});

async function cargarGaleriaAdmin() {
    const lista = document.getElementById("lista-galeria-admin");
    const fotos = await estudio.obtenerGaleria();
    lista.innerHTML = fotos.length === 0 ? `<p class="hint">Usando fotos de muestra. Agregá tus propias fotos arriba.</p>` : "";

    fotos.forEach(f => {
        const div = document.createElement("div");
        div.className = "admin-list-item";
        div.innerHTML = `
            <div style="display:flex; align-items:center; gap:0.6rem;">
                <img src="${f.url}" alt="Miniatura" style="width:44px; height:44px; border-radius:8px; object-fit:cover;">
                <strong>${f.titulo || "Foto de galería"}</strong>
            </div>
            <button class="btn-cancel">Borrar</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            await estudio.eliminarFotoGaleria(f.id);
            await cargarGaleriaAdmin();
        });
        lista.appendChild(div);
    });
}

document.getElementById("form-galeria").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById("gal-file");
    if (!fileInput.files || !fileInput.files[0]) return alert("Seleccioná una foto.");

    const imagenBase64 = await comprimirImagenABase64(fileInput.files[0], 700, 0.82);
    const titulo = document.getElementById("gal-titulo").value.trim();
    await estudio.agregarFotoGaleria(imagenBase64, titulo);
    document.getElementById("form-galeria").reset();
    await cargarGaleriaAdmin();
    alert("Foto agregada a la galería.");
});

// ==========================================
// 5. RECORDATORIO WHATSAPP + REPROGRAMACIÓN + BALANCE
// ==========================================
function normalizarTelefonoAR(telRaw) {
    let digits = String(telRaw || "").replace(/\D/g, "");
    if (digits.startsWith("0")) digits = digits.slice(1);
    if (!digits.startsWith("54")) digits = "549" + digits;
    return digits;
}

function enviarRecordatorioWhatsApp(turno) {
    const telefono = normalizarTelefonoAR(turno.clienteTelefono);
    const [a, m, d] = turno.fecha.split("-");
    const horaTxt = EstudioService.formatearHora(turno.horaInicio);

    // Detectar si el turno es mañana respecto a hoy
    const maniana = new Date();
    maniana.setDate(maniana.getDate() + 1);
    const manianaLocal = `${maniana.getFullYear()}-${String(maniana.getMonth() + 1).padStart(2, "0")}-${String(maniana.getDate()).padStart(2, "0")}`;
    const cuandoTxt = turno.fecha === manianaLocal ? "mañana" : `el día ${d}/${m}/${a}`;

    const mensaje = `Hola *${turno.clienteNombre}*! ✨ Te recordamos tu turno en *Lashes Coty* para *${cuandoTxt}* a las *${horaTxt} hs* (${turno.servicioNombre}).\n\nPor favor confirmame si asistís. ¡Te espero! 💖`;
    window.open(`https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`, "_blank");
}

// --- MODAL DE REPROGRAMACIÓN RÁPIDA ---
let turnoAReprogramar = null;
let nuevaHoraSeleccionada = null;
const modalReprog = document.getElementById("reprogramar-modal");
const inputReprogFecha = document.getElementById("reprog-fecha");
const btnConfirmarReprog = document.getElementById("btn-confirmar-reprog");

async function abrirModalReprogramar(turno) {
    turnoAReprogramar = turno;
    nuevaHoraSeleccionada = null;
    btnConfirmarReprog.disabled = true;

    const horaActualTxt = EstudioService.formatearHora(turno.horaInicio);
    const fechaActualTxt = turno.fecha.split("-").reverse().join("/");
    document.getElementById("reprog-info-cliente").innerHTML =
        `Clienta: <strong>${turno.clienteNombre}</strong> · ${turno.servicioNombre} (${turno.duracionMinutos} min)<br>Turno actual: <strong>${fechaActualTxt} a las ${horaActualTxt} hs</strong>`;

    inputReprogFecha.min = new Date().toISOString().split("T")[0];
    inputReprogFecha.value = turno.fecha;
    modalReprog.style.display = "flex";
    await cargarSlotsReprogramacion();
}

async function cargarSlotsReprogramacion() {
    const grid = document.getElementById("reprog-slots-grid");
    grid.innerHTML = `<p class="hint" style="grid-column:1/-1;">Buscando horarios disponibles...</p>`;
    nuevaHoraSeleccionada = null;
    btnConfirmarReprog.disabled = true;

    const fechaElegida = inputReprogFecha.value;
    const { slots } = await estudio.obtenerHorariosDisponibles(fechaElegida, turnoAReprogramar.duracionMinutos);

    grid.innerHTML = "";
    if (slots.length === 0) {
        grid.innerHTML = `<p class="hint" style="grid-column:1/-1;">No hay horarios libres para esta fecha.</p>`;
        return;
    }

    slots.forEach(mins => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "slot-btn";
        btn.textContent = EstudioService.formatearHora(mins);
        btn.addEventListener("click", () => {
            grid.querySelectorAll(".slot-btn").forEach(b => b.classList.remove("selected"));
            btn.classList.add("selected");
            nuevaHoraSeleccionada = mins;
            btnConfirmarReprog.disabled = false;
        });
        grid.appendChild(btn);
    });
}

inputReprogFecha?.addEventListener("change", cargarSlotsReprogramacion);
document.getElementById("btn-cerrar-reprog")?.addEventListener("click", () => {
    modalReprog.style.display = "none";
});

btnConfirmarReprog?.addEventListener("click", async () => {
    if (!turnoAReprogramar || nuevaHoraSeleccionada === null) return;
    btnConfirmarReprog.disabled = true;
    btnConfirmarReprog.textContent = "Moviendo turno...";

    try {
        await estudio.reprogramarTurno(
            turnoAReprogramar.id,
            inputReprogFecha.value,
            nuevaHoraSeleccionada,
            turnoAReprogramar.duracionMinutos
        );
        modalReprog.style.display = "none";
        alert("Turno reprogramado correctamente.");
    } catch (err) {
        alert(err.message);
    } finally {
        btnConfirmarReprog.textContent = "Confirmar cambio de horario";
        btnConfirmarReprog.disabled = false;
    }
});

// --- PESTAÑA BALANCE MENSUAL ---
const inputBalanceMes = document.getElementById("balance-mes");

async function cargarBalanceMensual() {
    if (!inputBalanceMes) return;
    const mesSeleccionado = inputBalanceMes.value;
    if (!mesSeleccionado) return;

    const turnosMes = await estudio.obtenerTurnosPorMes(mesSeleccionado);
    const confirmados = turnosMes.filter(t => t.estado === "CONFIRMADO");

    let totalFacturado = 0;
    let totalSenias = 0;
    const conteoServicios = {};

    confirmados.forEach(t => {
        const total = Number(t.precioTotal) || 0;
        const senia = Number(t.seniaMonto) || 0;
        totalFacturado += total;
        totalSenias += senia;
        conteoServicios[t.servicioNombre] = (conteoServicios[t.servicioNombre] || 0) + 1;
    });

    const saldoRestante = Math.max(0, totalFacturado - totalSenias);

    document.getElementById("bal-cantidad").textContent = confirmados.length;
    document.getElementById("bal-total").textContent = `$${totalFacturado.toLocaleString("es-AR")}`;
    document.getElementById("bal-senias").textContent = `$${totalSenias.toLocaleString("es-AR")}`;
    document.getElementById("bal-saldo").textContent = `$${saldoRestante.toLocaleString("es-AR")}`;

    const ranking = Object.entries(conteoServicios).sort((a, b) => b[1] - a[1]);
    document.getElementById("bal-top-servicio").textContent =
        ranking.length > 0 ? `${ranking[0][0]} (${ranking[0][1]} turnos)` : "Sin turnos confirmados este mes";

    const desgloseCont = document.getElementById("bal-desglose-servicios");
    if (ranking.length === 0) {
        desgloseCont.innerHTML = `<p class="hint">No hay datos para mostrar en este período.</p>`;
    } else {
        desgloseCont.innerHTML = ranking.map(([nombre, cant]) => `
            <div class="admin-list-item">
                <span>${nombre}</span>
                <strong>${cant} ${cant === 1 ? "turno" : "turnos"}</strong>
            </div>
        `).join("");
    }
}

// Inicializar todo el panel
const hoy = new Date().toISOString().split("T")[0];

if (inputBalanceMes) {
    inputBalanceMes.value = hoy.slice(0, 7); // "YYYY-MM" actual
    inputBalanceMes.addEventListener("change", cargarBalanceMensual);
    document.querySelector('[data-tab="tab-balance"]')?.addEventListener("click", cargarBalanceMensual);
}

inputFechaAdmin.value = "";
suscribirTurnosFecha();
inputFechaAdmin.addEventListener("change", () => suscribirTurnosFecha(inputFechaAdmin.value));

cargarServiciosAdmin();
cargarProductosAdmin();
cargarConfiguracionYBloqueos();
cargarGaleriaAdmin();