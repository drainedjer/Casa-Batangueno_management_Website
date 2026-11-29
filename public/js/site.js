/* site.js - customer portal: home teaser/search redirect, rentals filters, cards, map, details modal, application form */
let map, markerLayer, current = [];

const ALANGILAN = [13.7845, 121.0735];

function initMap() {
  map = L.map('map').setView(ALANGILAN, 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
}

function drawMap(list) {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  list.forEach((p) => {
    L.marker([p.latitude, p.longitude]).addTo(markerLayer).bindPopup(
      `<strong>${esc(p.name)}</strong><br>${money(p.monthlyPrice)}/mo<br><a href="#" data-details="${p.id}">View details</a>`);
  });
  if (list.length) map.fitBounds(list.map((p) => [p.latitude, p.longitude]), { padding: [40, 40], maxZoom: 15 });
  else map.setView(ALANGILAN, 15);
}

function cardHtml(p) {
  const tags = (p.amenities || []).slice(0, 3).map((a) => `<span class="badge">${esc(a)}</span>`).join('');
  return `<article class="card"><img loading="lazy" src="${esc((p.images && p.images[0]) || '/images/APT-01.png')}" alt="${esc(p.name)}">
    <div class="body"><span class="badge b-info" style="align-self:flex-start">${esc(p.propertyType)}</span>
    <h3>${esc(p.name)}</h3><div class="muted">Location: ${esc(p.city)}</div>
    <div class="price">${money(p.monthlyPrice)} <small>/ month</small></div>
    <div class="muted">${p.availableRoomsCount} of ${p.totalRoomsCount} rooms available</div>
    <div class="tags">${tags}</div>
    <p class="muted" style="margin:4px 0">${esc((p.description || '').slice(0, 95))}…</p>
    <button class="btn" data-details="${p.id}">View details</button></div></article>`;
}

function populateAmenities(list) {
  const sel = $('#amenity');
  if (!sel) return;
  const currentVal = sel.value;
  const all = [...new Set(list.flatMap((p) => p.amenities || []))].sort();
  sel.innerHTML = '<option value="">Any amenity</option>' + all.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  if (currentVal) sel.value = currentVal;
}

function readFilterParams() {
  const params = new URLSearchParams();
  ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
    const el = $('#' + id);
    if (el && el.value.trim()) params.set(id, el.value.trim());
  });
  const avail = $('#onlyAvailable');
  if (avail && avail.checked) params.set('onlyAvailable', 'true');
  return params;
}

function applyQueryParams() {
  const qs = new URLSearchParams(location.search);
  ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
    const el = $('#' + id);
    if (el && qs.has(id)) el.value = qs.get(id);
  });
  const avail = $('#onlyAvailable');
  if (avail && qs.get('onlyAvailable') === 'true') avail.checked = true;
}

async function loadProperties() {
  const cardsEl = $('#cards');
  if (!cardsEl) return;
  const params = readFilterParams();
  try {
    current = await api('/public/properties?' + params);
    if ($('#count')) $('#count').textContent = `${current.length} propert${current.length === 1 ? 'y' : 'ies'} found`;
    cardsEl.innerHTML = current.length ? current.map(cardHtml).join('') : '<div class="empty">No properties match your filters.</div>';
    drawMap(current);
  } catch (e) {
    cardsEl.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

async function loadFeatured() {
  const featuredEl = $('#featuredCards');
  if (!featuredEl) return;
  try {
    const all = await api('/public/properties');
    populateAmenities(all);
    const featured = all.slice(0, 3);
    featuredEl.innerHTML = featured.length ? featured.map(cardHtml).join('') : '<div class="empty">No featured properties available right now.</div>';
  } catch (e) {
    featuredEl.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

async function openDetails(id) {
  const p = await api('/public/properties/' + id);
  const imgs = p.images.length ? p.images : [];
  const rooms = p.rooms.map((r) => `<tr><td>${esc(r.roomNumber)}</td><td>${esc(r.roomType)}</td><td>${r.availableBeds}/${r.capacity}</td><td>${money(r.monthlyPrice)}</td><td>${badge(r.status)}</td></tr>`).join('');
  const m = openModal(`<div class="modal-head"><h2>${esc(p.name)}</h2><button class="x" data-close aria-label="Close">×</button></div>
    <div class="gallery"><img src="${esc(imgs[0] || '')}" alt=""><img src="${esc(imgs[1] || imgs[0] || '')}" alt=""></div>
    <p><span class="badge b-info">${esc(p.propertyType)}</span> <span class="muted">${esc(p.address)}, ${esc(p.city)}</span></p>
    <div class="price">${money(p.monthlyPrice)} <small>/ month</small></div><p>${esc(p.description)}</p>
    <h3>Rooms</h3><div style="overflow:auto"><table class="t"><tr><th>Room</th><th>Type</th><th>Beds free</th><th>Price</th><th>Status</th></tr>${rooms}</table></div>
    <h3 style="margin-top:14px">Amenities</h3><div class="tags">${p.amenities.map((a) => `<span class="badge">${esc(a)}</span>`).join('')}</div>
    <h3 style="margin-top:14px">House rules</h3><ul>${p.houseRules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <p class="muted">Contact: ${esc(p.contactPhone)} · ${esc(p.contactEmail)}</p>
    <div id="miniMap" style="height:200px;border-radius:10px;margin:10px 0"></div>
    <button class="btn" id="applyBtn">Apply for this property</button>`);
  const mm = L.map($('#miniMap', m)).setView([p.latitude, p.longitude], 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(mm);
  L.marker([p.latitude, p.longitude]).addTo(mm);
  $('#applyBtn', m).onclick = () => { m.remove(); openApply(p); };
}

async function openApply(p) {
  const types = ['Apartment', 'Dormitory', 'Boarding House', 'Studio Unit', 'Shared Room', 'Private Room'];
  const minDate = new Date().toISOString().slice(0, 10);
  let me = null;
  if (typeof CUSTOMER_TOKEN_KEY === 'string' && localStorage.getItem(CUSTOMER_TOKEN_KEY)) {
    try {
      const u = await api('/auth/me', { tokenKey: CUSTOMER_TOKEN_KEY });
      if (u && u.role === 'customer') me = u;
    } catch {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    }
  }
  const formatPhDigits = (val) => {
    let d = String(val || '').replace(/\D/g, '');
    if (d.startsWith('63') && d.length > 10) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    d = d.slice(0, 10);
    return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean).join(' ');
  };
  const prefillPhone = me && me.phone ? formatPhDigits(me.phone) : '';
  const m = openModal(`<div class="modal-head"><h2>Apply: ${esc(p.name)}</h2><button class="x" data-close aria-label="Close">×</button></div>
    ${me ? `<p class="muted" style="margin-top:0">Applying as <strong>${esc(me.fullName)}</strong></p>` : ''}
    <form id="applyForm"><div class="grid2">
    <div class="field"><label>Full name *</label><input name="fullName" value="${esc(me ? me.fullName : '')}" required></div>
    <div class="field"><label>Email *</label><input name="email" type="email" value="${esc(me ? me.email : '')}" required></div>
    <div class="field"><label>Contact number *</label><div class="phone-wrap"><span class="phone-prefix">+63</span><input name="contactNumber" type="tel" inputmode="numeric" maxlength="12" placeholder="9** *** ****" value="${esc(prefillPhone)}" required autocomplete="tel-national"></div></div>
    <div class="field"><label>Preferred room type</label><select name="preferredRoomType">${types.map((t) => `<option ${t === p.propertyType ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="field"><label>Expected move-in *</label><input name="expectedMoveInDate" type="date" min="${minDate}" required></div>
    <div class="field"><label>Occupants</label><input name="occupants" type="number" min="1" max="10" value="1"></div></div>
    <div class="field"><label>Message</label><textarea name="message" rows="3" maxlength="500"></textarea></div>
    <button class="btn" type="submit">Submit application</button></form>`);
  const phoneInput = $('#applyForm [name=contactNumber]', m);
  if (phoneInput) {
    phoneInput.addEventListener('input', () => {
      phoneInput.value = formatPhDigits(phoneInput.value);
    });
  }
  $('#applyForm', m).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = $('button[type="submit"]', form);
    const body = Object.fromEntries(new FormData(form));
    const digits = String(body.contactNumber || '').replace(/\D/g, '');
    if (!/^9\d{9}$/.test(digits)) {
      return toast('Contact number must follow +63 9** *** **** format.', true);
    }
    body.contactNumber = `+63 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 10)}`;
    body.propertyId = p.id;
    const origLabel = submitBtn ? submitBtn.textContent : 'Submit application';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';
    }
    try {
      const opts = { method: 'POST', body };
      if (me && typeof CUSTOMER_TOKEN_KEY === 'string') opts.tokenKey = CUSTOMER_TOKEN_KEY;
      const r = await api('/public/applications', opts);
      const sentNote = r.emailSent
        ? `A confirmation email was sent to <strong>${esc(r.email)}</strong>. Please open your inbox and click the confirmation link to confirm your application.`
        : `Your application was saved for <strong>${esc(r.email)}</strong>. Automated email delivery is not configured on the server yet, so the confirmation email could not be sent automatically.`;
      $('.modal', m).innerHTML = `<div class="modal-head"><h2>Application Received!</h2><button class="x" data-close aria-label="Close">×</button></div>
        <p>Your reference number:</p><div class="ref">${esc(r.referenceNumber)}</div>
        <p class="muted">Status: ${esc(r.status)} · ${sentNote}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
          <button class="btn ghost" type="button" id="resendConfirmBtn">Resend confirmation email</button>
          <button class="btn" type="button" data-close>Done</button>
        </div>`;
      const resendBtn = $('#resendConfirmBtn', m);
      if (resendBtn) {
        resendBtn.onclick = async () => {
          resendBtn.disabled = true;
          resendBtn.textContent = 'Sending…';
          try {
            const rr = await api('/public/applications/resend-confirmation', {
              method: 'POST',
              body: { referenceNumber: r.referenceNumber, email: r.email },
              tokenKey: null,
            });
            if (rr.alreadyConfirmed) toast('Your application is already confirmed.');
            else if (rr.emailSent) toast('Confirmation email resent to ' + r.email + '.');
            else toast('Email delivery is not configured on the server yet.', true);
          } catch (err) {
            toast(err.message, true);
          } finally {
            if (resendBtn.isConnected) {
              resendBtn.disabled = false;
              resendBtn.textContent = 'Resend confirmation email';
            }
          }
        };
      }
    } catch (err) {
      toast(err.message, true);
      if (submitBtn && submitBtn.isConnected) {
        submitBtn.disabled = false;
        submitBtn.textContent = origLabel;
      }
    }
  };
}

document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-details]');
  if (d) { e.preventDefault(); openDetails(d.dataset.details).catch((x) => toast(x.message, true)); }
});

(async function start() {
  if ($('#map')) initMap();

  if ($('#homeSearch')) {
    $('#homeSearch').addEventListener('submit', (e) => {
      e.preventDefault();
      const params = readFilterParams();
      const qs = params.toString();
      location.href = '/rentals.html' + (qs ? '?' + qs : '');
    });
  }

  if ($('#featuredCards')) {
    await loadFeatured();
  }

  if ($('#filters')) {
    try {
      const allProps = await api('/public/properties');
      populateAmenities(allProps);
    } catch (_) {
      // loadProperties will surface any API error in #cards
    }
    applyQueryParams();
    await loadProperties();

    let timer;
    $('#filters').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(loadProperties, 250); });
    if ($('#onlyAvailable')) $('#onlyAvailable').onchange = loadProperties;
    if ($('#amenity')) $('#amenity').onchange = loadProperties;
    if ($('#reset')) {
      $('#reset').onclick = () => {
        ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
          if ($('#' + id)) $('#' + id).value = '';
        });
        if ($('#onlyAvailable')) $('#onlyAvailable').checked = false;
        if (history.replaceState) history.replaceState(null, '', '/rentals.html');
        loadProperties();
      };
    }
  }
})();
