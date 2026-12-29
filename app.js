import { EstudioService } from "./models.js";

const estudio = new EstudioService();

let configActual = null;
let serviciosLista = [];
let productosLista = [];
let galeriaLista = [];
let pasoActual = 1;
let categoriaFiltro = "TODOS";
let textoBusqueda = "";

const reservaState = {
    servicio: null,
    tipoTarifa: null,
    precioBase: 0,
    recargoAplicado: 0,
    motivoRecargo: "",
    esFeriadoDia: false,
    motivoFeriadoDia: "",
    fecha: "",
    horaInicio: null
};

const viewHome = document.getElementById("view-home");
const viewBooking = document.getElementById("view-booking");

function calcularTotalConRecargos() {
    return reservaState.precioBase + reservaState.recargoAplicado;
}

function actualizarBarraInferior() {
    if (!reservaState.servicio) return;
    const total = calcularTotalConRecargos();
    const extraTxt = reservaState.recargoAplicado > 0 ? " (+ recargo)" : "";
    document.getElementById("bar-label").textContent = `${reservaState.servicio.nombre}${extraTxt}`;
    document.getElementById("bar-total").textContent = `$${Number(total).toLocaleString('es-AR')}`;
}

// ==========================================
// 1. CARGA INICIAL DE PORTADA (HOME) CON CACHÉ
// ==========================================
const CACHE_KEY = "lashes_coty_portada_v2";

function renderizarPortada(config, servicios, productos, galeria) {
    if (!config) return;

    configActual = config;
    serviciosLista = servicios || [];
    productosLista = productos || [];
    galeriaLista = galeria || [];

    // 1. Logo y textos del estudio
    const heroLogo = document.getElementById("hero-logo");
    if (heroLogo) {
        if (config.logoUrl) {
            heroLogo.src = config.logoUrl;
            heroLogo.style.display = "block";
        } else {
            heroLogo.style.display = "none";
        }
    }

    if (config.instagram) document.getElementById("hero-ig").textContent = config.instagram;
    if (config.nombreEstudio) document.getElementById("hero-title").textContent = config.nombreEstudio;
    if (config.bio) document.getElementById("hero-bio").textContent = config.bio;

    // 2. Aplicar límite máximo de fecha al calendario si está configurado
    if (inputBookingDate) {
        if (config.fechaMaximaReserva) {
            inputBookingDate.max = config.fechaMaximaReserva;
        } else {
            inputBookingDate.removeAttribute("max");
        }
    }

// 3. Galería de trabajos (usa .gallery-slide y .gallery-caption de styles.css)
    const carousel = document.getElementById("home-gallery-carousel");
    if (carousel) {
        const fotosMostrar = galeriaLista.length > 0 ? galeriaLista : [
            { url: "https://images.unsplash.com/photo-1583001931096-959e9a1a6223?auto=format&fit=crop&w=600&q=80", titulo: "Volumen Medio" },
            { url: "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=600&q=80", titulo: "Efecto Foxy" },
            { url: "https://images.unsplash.com/photo-1522337660859-02fbefca4702?auto=format&fit=crop&w=600&q=80", titulo: "Volumen Ruso" }
        ];

        carousel.innerHTML = fotosMostrar.map(f => 
            `
            <div class="gallery-slide">
                <img src="${f.url}" alt="${f.titulo || 'Trabajo Lashes Coty'}" loading="lazy">
                ${f.titulo ? `<div class="gallery-caption">${f.titulo}</div>` : ""}
            </div>
        `).join("");
        
        carousel.querySelectorAll("img").forEach((img, i) => {
            const foto = fotosMostrar[i];
            img.style.cursor = "zoom-in";
            img.addEventListener("click", () => abrirLightbox(foto.url, foto.titulo || ""));
        });
    }

    // 4. Productos a la venta (usa .product-brand, .product-title, .product-price, .btn-olive-sm)
    const secProductos = document.getElementById("section-productos");
    const gridProductos = document.getElementById("home-products-grid");
    if (gridProductos) {
        if (productosLista.length === 0) {
            if (secProductos) secProductos.style.display = "none";
        } else {
            if (secProductos) secProductos.style.display = "block";
            gridProductos.innerHTML = "";
            productosLista.forEach(prod => {
                const card = document.createElement("div");
                card.className = "product-card";
                const esAConsultar = prod.consultarPrecio || !prod.precio;
                const precioMostrar = esAConsultar ? "Consultar valor" : `$${Number(prod.precio).toLocaleString("es-AR")}`;
                const btnTexto = esAConsultar ? "Consultar" : "Encargar";
                const imgTag = prod.imagenUrl
                    ? `<img src="${prod.imagenUrl}" alt="${prod.nombre}" style="cursor:zoom-in;" onerror="this.style.display='none'">`
                    : "";

                card.innerHTML = `
                    <div>
                        ${imgTag}
                        <span class="product-brand">${prod.marca || ""}</span>
                        <div class="product-title">${prod.nombre}</div>
                    </div>
                    <div>
                        <div class="product-price">${precioMostrar}</div>
                        <button type="button" class="btn-olive-sm">${btnTexto}</button>
                    </div>
                `;

                const imgProd = card.querySelector("img");
                if (imgProd) {
                    imgProd.addEventListener("click", () => abrirLightbox(prod.imagenUrl, prod.nombre));
                }

                card.querySelector("button").addEventListener("click", () => abrirModalProducto(prod));
                gridProductos.appendChild(card);
            });
        }
    }

    // 5. Horarios de Atención (usa .hours-line para que en PC se vea en 2 columnas)
    const hoursList = document.getElementById("home-hours-list");
    if (hoursList && config.horariosSemana) {
        const ordenDias = [1, 2, 3, 4, 5, 6, 0];
        const nombresDias = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

        hoursList.innerHTML = ordenDias.map(d => {
            const regla = config.horariosSemana[d];
            const horarioTxt = regla && regla.abierto
                ? `${EstudioService.formatearHora(regla.apertura)} - ${EstudioService.formatearHora(regla.cierre)} hs`
                : `<span style="color:var(--muted);">Cerrado</span>`;

            return `
                <div class="hours-line">
                    <span>${nombresDias[d]}</span>
                    <strong>${horarioTxt}</strong>
                </div>
            `;
        }).join("");
    }
}

async function cargarPortada() {
    // Paso A: Pintar al instante desde caché local si existe
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
        try {
            const cached = JSON.parse(cachedRaw);
            renderizarPortada(cached.config, cached.servicios, cached.productos, cached.galeria);
        } catch {
            localStorage.removeItem(CACHE_KEY);
        }
    }

    // Paso B: Consultar Firestore en segundo plano para traer cambios frescos
    await estudio.inicializarCatalogoBaseSiVacio();
    const [config, servicios, productos, galeria] = await Promise.all([
        estudio.obtenerConfiguracion(),
        estudio.obtenerServicios(),
        estudio.obtenerProductos(),
        estudio.obtenerGaleria()
    ]);

    renderizarPortada(config, servicios, productos, galeria);

    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ config, servicios, productos, galeria }));
    } catch {
        console.warn("Caché local llena por peso de imágenes, operando directo desde nube.");
    }
}

// ==========================================
// 2. MODAL DE PRODUCTOS POR WHATSAPP
// ==========================================
let productoSeleccionadoModal = null;
const productModal = document.getElementById("product-modal");

function abrirModalProducto(prod) {
    productoSeleccionadoModal = prod;
    const esAConsultar = prod.consultarPrecio || !prod.precio;
    document.getElementById("modal-prod-title").textContent = `${prod.marca} — ${prod.nombre}`;
    document.getElementById("modal-prod-price").textContent = esAConsultar
        ? "Valor a consultar por WhatsApp"
        : `$${Number(prod.precio).toLocaleString('es-AR')}`;
    productModal.style.display = "flex";
}

document.getElementById("btn-close-modal").addEventListener("click", () => {
    productModal.style.display = "none";
});

document.getElementById("btn-send-product-wa").addEventListener("click", () => {
    const cliente = document.getElementById("modal-client-name").value.trim() || "una clienta";
    const esAConsultar = productoSeleccionadoModal.consultarPrecio || !productoSeleccionadoModal.precio;
    const tipoLabel = productoSeleccionadoModal.tipo === "CURSO"
        ? "Curso"
        : (productoSeleccionadoModal.tipo === "GIFTCARD" ? "Gift Card" : "Producto");

    const msg = esAConsultar
        ? `Hola Coty! Soy *${cliente}* y quería consultar el valor y detalles de:\n\n` +
          `✨ *${tipoLabel}:* ${productoSeleccionadoModal.nombre} (${productoSeleccionadoModal.marca})\n\n` + `¿Me podrías pasar más info?`
        : `Hola Coty! Soy *${cliente}* y me gustaría encargar este producto para retirar en el estudio:\n\n` +
          `🛍️ *${tipoLabel}:* ${productoSeleccionadoModal.nombre} (${productoSeleccionadoModal.marca})\n` + 
          `💵 *Precio:* $${Number(productoSeleccionadoModal.precio).toLocaleString('es-AR')}\n\n` + `¿Tenés stock disponible?`;

    const textoFinal = prepararTextoWhatsApp(msg);
    const urlWp = `https://api.whatsapp.com/send?phone=${configActual.whatsappNumero}&text=${encodeURIComponent(textoFinal)}`;
    window.open(urlWp, "_blank");
});

// ==========================================
// 3. FLUJO DE RESERVA EN 4 PASOS
// ==========================================
document.getElementById("btn-start-booking").addEventListener("click", () => {
    viewHome.style.display = "none";
    viewBooking.style.display = "block";
    irAPaso(1);
    renderizarServiciosBooking();
});

function irAPaso(numPaso) {
    pasoActual = numPaso;
    [1, 2, 3, 4].forEach(n => {
        document.getElementById(`step-${n}`).style.display = n === numPaso ? "block" : "none";
    });

    const titulos = {
        1: ["Paso 01 de 04", "Seleccioná tu servicio", "25%", "Continuar"],
        2: ["Paso 02 de 04", "Elegí fecha y horario", "50%", "Continuar"],
        3: ["Paso 03 de 04", "Completá tus datos", "75%", "Revisar resumen"],
        4: ["Paso 04 de 04", "Confirmación y Seña", "100%", "Confirmar y enviar comprobante"]
    };

    document.getElementById("step-indicator").textContent = titulos[numPaso][0];
    document.getElementById("step-title").textContent = titulos[numPaso][1];
    document.getElementById("progress-fill").style.width = titulos[numPaso][2];
    document.getElementById("btn-next-step").textContent = titulos[numPaso][3];
    window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("btn-back-step").addEventListener("click", () => {
    if (pasoActual > 1) {
        irAPaso(pasoActual - 1);
    } else {
        viewBooking.style.display = "none";
        viewHome.style.display = "block";
    }
});

// --- PASO 01: RENDERIZADO Y SELECCIÓN DE SERVICIO ---
function renderizarServiciosBooking() {
    const container = document.getElementById("booking-services-list");
    container.innerHTML = "";

    const filtrados = serviciosLista.filter(s => {
        const nombreLower = s.nombre.toLowerCase();
        if (nombreLower.includes("feriado") || nombreLower.includes("horario extra")) return false;

        const coincideCat = categoriaFiltro === "TODOS" || s.categoria === categoriaFiltro;
        const coincideTxt = nombreLower.includes(textoBusqueda.toLowerCase());
        return coincideCat && coincideTxt;
    });

    filtrados.forEach(srv => {
        const esSeleccionado = reservaState.servicio && reservaState.servicio.id === srv.id;
        const card = document.createElement("div");
        card.className = `srv-select-card ${esSeleccionado ? "selected" : ""}`;

        let botonesTarifaHTML = "";
        if (srv.precioServis) {
            const selCol = esSeleccionado && reservaState.tipoTarifa === "COLOCACION" ? "chosen" : "";
            const selSrv = esSeleccionado && reservaState.tipoTarifa === "SERVIS" ? "chosen" : "";
            botonesTarifaHTML = `
                <div class="tariff-buttons">
                    <button type="button" class="tariff-btn ${selCol}" data-tipo="COLOCACION">
                        1ra Vez • $${Number(srv.precioNormal).toLocaleString('es-AR')}
                    </button>
                    <button type="button" class="tariff-btn ${selSrv}" data-tipo="SERVIS">
                        Servis • $${Number(srv.precioServis).toLocaleString('es-AR')}
                    </button>
                </div>
            `;
        } else {
            const selUnico = esSeleccionado ? "chosen" : "";
            botonesTarifaHTML = `
                <button type="button" class="tariff-btn ${selUnico}" style="width:100%;" data-tipo="UNICO">
                    Seleccionar • $${Number(srv.precioNormal).toLocaleString('es-AR')}
                </button>
            `;
        }

        card.innerHTML = `
            <div class="srv-select-header">
                <strong>${srv.nombre}</strong>
                <small>${srv.duracionMinutos} min</small>
            </div>
            <p class="srv-select-desc">${srv.descripcion || ""}</p>
            ${botonesTarifaHTML}
        `;

        card.querySelectorAll(".tariff-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const tipo = btn.dataset.tipo;
                reservaState.servicio = srv;
                reservaState.tipoTarifa = tipo;
                reservaState.precioBase = tipo === "SERVIS" ? srv.precioServis : srv.precioNormal;
                reservaState.recargoAplicado = 0;
                reservaState.motivoRecargo = "";

                actualizarBarraInferior();
                renderizarServiciosBooking();
            });
        });

        container.appendChild(card);
    });
}

document.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
        document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        categoriaFiltro = chip.dataset.cat;
        renderizarServiciosBooking();
    });
});

document.getElementById("search-service").addEventListener("input", (e) => {
    textoBusqueda = e.target.value;
    renderizarServiciosBooking();
});

// --- PASO 02: FECHA, HORARIOS Y RECARGOS AUTOMÁTICOS ---
const inputBookingDate = document.getElementById("booking-date");
const surchargeAlert = document.getElementById("surcharge-alert");
const hoyISO = new Date().toISOString().split("T")[0];
inputBookingDate.min = hoyISO;
inputBookingDate.value = hoyISO;

function evaluarRecargosAutomaticos() {
    let recargo = 0;
    const motivos = [];

    if (reservaState.esFeriadoDia) {
        recargo += Number(configActual.recargoFeriado || 10000);
        motivos.push(`Fecha feriado (${reservaState.motivoFeriadoDia || "Feriado"}): +$${Number(configActual.recargoFeriado || 10000).toLocaleString('es-AR')}`);
    }

    if (reservaState.horaInicio !== null && reservaState.horaInicio >= 1080) {
        recargo += Number(configActual.recargoHorarioExtra || 10000);
        motivos.push(`Turno desde las 18:00 hs (horario extra): +$${Number(configActual.recargoHorarioExtra || 10000).toLocaleString('es-AR')}`);
    }

    reservaState.recargoAplicado = recargo;
    reservaState.motivoRecargo = motivos.join(" | ");

    if (recargo > 0) {
        surchargeAlert.style.display = "block";
        surchargeAlert.innerHTML = `⚠️ <strong>Adicional aplicado automáticamente:</strong><br>${motivos.join("<br>")}`;
    } else {
        surchargeAlert.style.display = "none";
    }

    actualizarBarraInferior();
}

async function cargarSlotsPaso2() {
    const grid = document.getElementById("booking-slots-grid");
    grid.innerHTML = `<p class="hint" style="grid-column:1/-1;">Buscando horarios libres...</p>`;
    reservaState.horaInicio = null;
    reservaState.fecha = inputBookingDate.value;

    const { slots, esFeriado, motivoFeriado, fueraDeRango } = await estudio.obtenerHorariosDisponibles(reservaState.fecha, reservaState.servicio.duracionMinutos);
    reservaState.esFeriadoDia = esFeriado;
    reservaState.motivoFeriadoDia = motivoFeriado;
    evaluarRecargosAutomaticos();

    grid.innerHTML = "";

    if (fueraDeRango) {
        const limiteTxt = configActual.fechaMaximaReserva.split("-").reverse().join("/");
        grid.innerHTML = `<p class="hint" style="grid-column:1/-1;">La agenda solo está habilitada hasta el ${limiteTxt}.</p>`;
        return;
    }

    if (slots.length === 0) {
        grid.innerHTML = `<p class="hint" style="grid-column:1/-1;">No hay turnos disponibles para este día (cerrado o agenda completa). Probá otra fecha.</p>`;
        return;
    }

    slots.forEach(mins => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "slot-btn";
        const esExtra = mins >= 1080;
        btn.innerHTML = `${EstudioService.formatearHora(mins)}${esExtra ? '<br><small style="font-size:0.65rem; font-weight:500;">+Extra</small>' : ''}`;

        btn.addEventListener("click", () => {
            document.querySelectorAll("#booking-slots-grid .slot-btn").forEach(b => b.classList.remove("selected"));
            btn.classList.add("selected");
            reservaState.horaInicio = mins;
            evaluarRecargosAutomaticos();
        });
        grid.appendChild(btn);
    });
}

inputBookingDate.addEventListener("change", cargarSlotsPaso2);

// --- PASO 04: RESUMEN Y COPIAR ALIAS ---
function prepararPaso4() {
    const senia = configActual.montoSeniaFija;
    const totalFinal = calcularTotalConRecargos();
    const saldoRestante = Math.max(0, totalFinal - senia);
    const [a, m, d] = reservaState.fecha.split("-");

    const filaRecargo = reservaState.recargoAplicado > 0
        ? `<div><span>Adicional (${reservaState.motivoRecargo})</span><strong>+$${Number(reservaState.recargoAplicado).toLocaleString('es-AR')}</strong></div>`
        : "";

    document.getElementById("booking-summary-details").innerHTML = `
        <div><span>Servicio</span><strong>${reservaState.servicio.nombre}</strong></div>
        <div><span>Modalidad</span><strong>${reservaState.tipoTarifa === "SERVIS" ? "Servis / Retoque" : "Colocación / Único"}</strong></div>
        <div><span>Fecha y hora</span><strong>${d}/${m}/${a} a las ${EstudioService.formatearHora(reservaState.horaInicio)} hs</strong></div>
        <div><span>Valor base</span><strong>$${Number(reservaState.precioBase).toLocaleString('es-AR')}</strong></div>
        ${filaRecargo}
        <div><span>Total final</span><strong>$${Number(totalFinal).toLocaleString('es-AR')}</strong></div>
    `;

    document.getElementById("summary-senia").textContent = `$${Number(senia).toLocaleString('es-AR')}`;
    document.getElementById("summary-alias").textContent = configActual.aliasBancario;
    document.getElementById("summary-saldo-info").textContent =
        `Saldo restante en el estudio: $${Number(saldoRestante).toLocaleString('es-AR')} en efectivo (o +$${Number(configActual.recargoTransferencia).toLocaleString('es-AR')} abonando el saldo por transferencia).`;
}

document.getElementById("btn-copy-alias").addEventListener("click", async (e) => {
    try {
        await navigator.clipboard.writeText(configActual.aliasBancario);
    } catch { /* fallback */ }
    e.target.textContent = "¡Copiado!";
    setTimeout(() => e.target.textContent = "Copiar Alias", 2000);
});

// --- BOTÓN PRINCIPAL CONTINUAR / CONFIRMAR ---
document.getElementById("btn-next-step").addEventListener("click", async () => {
    if (pasoActual === 1) {
        if (!reservaState.servicio) return alert("Seleccioná un servicio y modalidad para continuar.");
        irAPaso(2);
        await cargarSlotsPaso2();
    } else if (pasoActual === 2) {
        if (reservaState.horaInicio === null) return alert("Elegí un horario disponible.");
        irAPaso(3);
    } else if (pasoActual === 3) {
        const nombre = document.getElementById("client-name").value.trim();
        const tel = document.getElementById("client-phone").value.trim();
        if (!nombre || !tel) return alert("Completá tu nombre y WhatsApp.");
        prepararPaso4();
        irAPaso(4);
    } else if (pasoActual === 4) {
        const btn = document.getElementById("btn-next-step");
        btn.disabled = true;
        btn.textContent = "Registrando turno...";

        try {
            const nombre = document.getElementById("client-name").value.trim();
            const telefono = document.getElementById("client-phone").value.trim();
            const notas = document.getElementById("client-notes").value.trim();
            const senia = configActual.montoSeniaFija;
            const totalFinal = calcularTotalConRecargos();

            await estudio.agendarTurno({
                clienteNombre: nombre,
                clienteTelefono: telefono,
                notas,
                servicioNombre: reservaState.servicio.nombre,
                tipoTarifa: reservaState.tipoTarifa,
                precioTotal: totalFinal,
                recargoAplicado: reservaState.recargoAplicado,
                motivoRecargo: reservaState.motivoRecargo,
                seniaMonto: senia,
                duracionMinutos: reservaState.servicio.duracionMinutos,
                fecha: reservaState.fecha,
                horaInicio: reservaState.horaInicio
            });

            const [a, m, d] = reservaState.fecha.split("-");
            const horaTxt = EstudioService.formatearHora(reservaState.horaInicio);
            const tipoTxt = reservaState.tipoTarifa === "SERVIS" ? " (Servis)" : "";
            const recargoLinea = reservaState.recargoAplicado > 0
                ? `⚠️ *Adicional aplicado:* +$${Number(reservaState.recargoAplicado).toLocaleString('es-AR')} (${reservaState.motivoRecargo})\n`
                : "";

            const mensaje = `Hola Coty! Acabo de reservar un turno en *${configActual.nombreEstudio}*:\n\n` +
                `✨ *Servicio:* ${reservaState.servicio.nombre}${tipoTxt}\n` +
                `📅 *Fecha:* ${d}/${m}/${a}\n` +
                `⏰ *Horario:* ${horaTxt} hs\n` +
                `👤 *Nombre:* ${nombre}\n` +
                recargoLinea +
                `💰 *Total del servicio:* $${Number(totalFinal).toLocaleString('es-AR')}\n` +
                `💸 *Seña a transferir:* $${Number(senia).toLocaleString('es-AR')}\n` +
                (notas ? `📝 *Nota:* ${notas}\n` : "") +
                `\nTe adjunto el comprobante de la seña para confirmar el turno 👇`;

            const textoFinal = prepararTextoWhatsApp(mensaje);
            const urlWp = `https://api.whatsapp.com/send?phone=${configActual.whatsappNumero}&text=${encodeURIComponent(textoFinal)}`;
            window.open(urlWp, "_blank");
        } catch (err) {
            alert(err.message);
            irAPaso(2);
            await cargarSlotsPaso2();
        } finally {
            btn.disabled = false;
        }
    }
});

const lightboxModal = document.getElementById("lightbox-modal");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");

function abrirLightbox(url, texto = "") {
    if (!url || !lightboxModal) return;
    lightboxImg.src = url;
    lightboxCaption.textContent = texto;
    lightboxModal.style.display = "flex";
}

document.getElementById("btn-cerrar-lightbox")?.addEventListener("click", () => {
    lightboxModal.style.display = "none";
});
lightboxModal?.addEventListener("click", (e) => {
    if (e.target === lightboxModal) lightboxModal.style.display = "none";
});

function prepararTextoWhatsApp(texto) {
    const esInstagram = /Instagram/i.test(navigator.userAgent || "");
    if (!esInstagram) return texto;

    return texto
        .replace(/✨|📅|⏰|👤|⚠️|💰|💸|📝|🛍️|💵/g, "•")
        .replace(/👇/g, "");
}

cargarPortada();