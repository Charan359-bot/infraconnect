/**
 * InfraConnect – Government Portal
 * app.js – Data fetching, rendering, filtering & search
 *
 * Data Strategy:
 * 1. Attempts live fetch from data.gov.in REST APIs
 * 2. Falls back to curated local JSON (schemes.json) if CORS / key missing
 * 3. All rendering is purely client-side
 */

'use strict';

/* ─── CONFIG ─────────────────────────────────────────── */
const CONFIG = {
  // Replace with your actual API key from https://data.gov.in/user/register
  DATA_GOV_API_KEY: 'YOUR_API_KEY_HERE',
  // Publicly accessible datasets (no key needed)
  OPEN_APIS: {
    // MyScheme open search API
    myscheme: 'https://api.myscheme.gov.in/search/v4/schemes?keyword=startup+msme&lang=en&consumerCode=website',
  },
  USE_LOCAL_FALLBACK: true,
};

/* ─── STATE ───────────────────────────────────────────── */
let allSchemes = [];
let activeCategory = 'all';
let activeSearch = '';

/* ─── DOM REFS ────────────────────────────────────────── */
const schemesGrid   = document.getElementById('schemesGrid');
const infraGrid     = document.getElementById('infraGrid');
const msmeGrid      = document.getElementById('msmeGrid');
const loadingEl     = document.getElementById('loadingSpinner');
const countEl       = document.getElementById('schemeCount');
const statSchemesEl = document.getElementById('statSchemes');
const noResultsEl   = document.getElementById('noResults');
const sortSelect    = document.getElementById('sortSelect');

/* ─── INIT ────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  setupFilters();
  setupSort();
  setupHamburger();
  fetchAllData();
  renderInfraCards();
  renderMSMECards();
});

/* ─── FETCH DATA ──────────────────────────────────────── */
async function fetchAllData() {
  showLoading(true);
  try {
    // Try MyScheme public API first
    const data = await tryFetchMyScheme();
    if (data && data.length > 0) {
      allSchemes = data;
    } else {
      throw new Error('API returned empty');
    }
  } catch (err) {
    console.warn('Live API fetch failed or rate-limited. Using local data.', err.message);
    allSchemes = await loadLocalSchemes();
  }
  showLoading(false);
  updateCount();
  renderSchemes(allSchemes);
}

async function tryFetchMyScheme() {
  // MyScheme.gov.in public API
  const url = 'https://api.myscheme.gov.in/search/v4/schemes?keyword=startup&lang=en&consumerCode=website&limit=30';
  const res = await fetch(url, {
    headers: { 'Accept': 'application/json' },
    mode: 'cors',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();

  // Parse MyScheme API response structure
  const schemes = (json?.data?.schemes || json?.schemes || []);
  return schemes.map(s => normalizeMyScheme(s));
}

function normalizeMyScheme(s) {
  return {
    id: s.schemeId || s.id || Math.random().toString(36).slice(2),
    title: s.schemeName || s.name || 'Unknown Scheme',
    ministry: s.nodeName || s.ministry || 'Government of India',
    description: s.briefDescription || s.description || 'Government scheme to support citizens and businesses.',
    category: guessCategory(s.schemeName || '', s.tags || []),
    beneficiary: s.beneficiaryType || 'Citizens',
    status: s.schemeStatus || 'Active',
    deadline: s.applicationDeadline || 'Ongoing',
    link: s.schemeUrl || `https://www.myscheme.gov.in/schemes/${s.schemeSlug || ''}`,
    icon: getCategoryIcon(guessCategory(s.schemeName || '', s.tags || [])),
  };
}

async function loadLocalSchemes() {
  try {
    const res = await fetch('schemes.json');
    if (!res.ok) throw new Error('No local file');
    return await res.json();
  } catch {
    return FALLBACK_SCHEMES;
  }
}

/* ─── RENDER SCHEMES ──────────────────────────────────── */
function renderSchemes(schemes) {
  let filtered = filterByCategory(schemes, activeCategory);
  filtered = filterBySearch(filtered, activeSearch);
  filtered = sortSchemes(filtered, sortSelect.value);

  schemesGrid.innerHTML = '';
  noResultsEl.style.display = filtered.length === 0 ? 'block' : 'none';

  filtered.forEach((scheme, i) => {
    const card = createSchemeCard(scheme, i);
    schemesGrid.appendChild(card);
  });

  updateCount(filtered.length);
}

function createSchemeCard(s, idx) {
  const card = document.createElement('div');
  card.className = 'scheme-card';
  card.style.animationDelay = `${idx * 0.04}s`;

  const cat = s.category || 'startup';
  const tagLabel = cat.charAt(0).toUpperCase() + cat.slice(1);

  card.innerHTML = `
    <div class="card-top">
      <span class="card-icon">${s.icon || '📋'}</span>
      <span class="card-tag tag-${cat}">${tagLabel}</span>
    </div>
    <div class="card-title">${escHtml(s.title)}</div>
    <div class="card-ministry">${escHtml(s.ministry)}</div>
    <div class="card-desc">${escHtml(s.description)}</div>
    <div class="card-meta">
      <span class="meta-pill">👤 ${escHtml(s.beneficiary || 'All Citizens')}</span>
      <span class="meta-pill">📅 ${escHtml(s.deadline || 'Ongoing')}</span>
      <span class="meta-pill">${s.status === 'Active' ? '🟢' : '🟡'} ${escHtml(s.status || 'Active')}</span>
    </div>
    <div class="card-actions">
      <button class="btn-primary" onclick="openModal(${JSON.stringify(JSON.stringify(s))})">View Details</button>
      <a class="btn-secondary" href="${escHtml(s.link || '#')}" target="_blank" rel="noopener">Apply ↗</a>
    </div>
  `;
  return card;
}

/* ─── MODAL ───────────────────────────────────────────── */
function openModal(schemeJson) {
  const s = JSON.parse(schemeJson);
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(overlay); });

  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-header">
        <div>
          <div style="font-size:2rem;margin-bottom:.5rem">${s.icon || '📋'}</div>
          <h2>${escHtml(s.title)}</h2>
          <div class="card-ministry">${escHtml(s.ministry)}</div>
        </div>
        <button class="modal-close" onclick="closeModal(document.querySelector('.modal-overlay'))" aria-label="Close">✕</button>
      </div>
      <div class="modal-body">
        <p>${escHtml(s.description)}</p>
        <div class="modal-detail"><span class="label">Category</span><span class="value">${escHtml(s.category)}</span></div>
        <div class="modal-detail"><span class="label">Beneficiary</span><span class="value">${escHtml(s.beneficiary || 'All Citizens')}</span></div>
        <div class="modal-detail"><span class="label">Status</span><span class="value">${escHtml(s.status || 'Active')}</span></div>
        <div class="modal-detail"><span class="label">Deadline</span><span class="value">${escHtml(s.deadline || 'Ongoing / Rolling')}</span></div>
        <div class="modal-detail"><span class="label">Ministry / Dept</span><span class="value">${escHtml(s.ministry)}</span></div>
        ${s.funding ? `<div class="modal-detail"><span class="label">Funding</span><span class="value">${escHtml(s.funding)}</span></div>` : ''}
        <div class="modal-actions">
          <a class="btn-primary" href="${escHtml(s.link || '#')}" target="_blank" rel="noopener" style="text-align:center">Apply on Official Portal ↗</a>
          <button class="btn-secondary" onclick="closeModal(document.querySelector('.modal-overlay'))">Close</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
}

function closeModal(overlay) {
  overlay.remove();
  document.body.style.overflow = '';
}

/* ─── INFRASTRUCTURE CARDS ────────────────────────────── */
function renderInfraCards() {
  const items = [
    { icon: '🛣️', title: 'PM Gati Shakti', desc: 'National Master Plan for multi-modal connectivity. Integrates 16 ministries for unified infra planning.', stats: [['Budget', '₹100 Lakh Cr+'], ['Projects', '1,600+ tracked'], ['Corridors', '35 economic']] },
    { icon: '📡', title: 'BharatNet', desc: 'Providing high-speed broadband to all 2.5 lakh Gram Panchayats, bridging the rural digital divide.', stats: [['GPs Connected', '2.1 Lakh+'], ['States', 'All 36'], ['Bandwidth', '1 Gbps']] },
    { icon: '🚇', title: 'Smart Cities Mission', desc: 'Developing 100 smart cities with sustainable and citizen-friendly infrastructure using technology.', stats: [['Cities', '100'], ['Investment', '₹2.05 Lakh Cr'], ['Projects', '7,900+']] },
    { icon: '⚡', title: 'PM Kusum Scheme', desc: 'Solar energy for farmers – solarizing agriculture pumps, feeders and setting up small power plants.', stats: [['Pumps', '20 Lakh target'], ['MW', '30,800 MW'], ['States', '25+']] },
    { icon: '🏗️', title: 'AMRUT 2.0', desc: 'Urban infrastructure development covering water, sewerage, septage management in 500 cities.', stats: [['Cities', '500'], ['Outlay', '₹2.87 Lakh Cr'], ['Water Taps', '2.68 Cr']] },
    { icon: '✈️', title: 'UDAN Scheme', desc: 'Regional Connectivity Scheme making air travel affordable and developing Tier-2 & 3 airports.', stats: [['Routes', '500+'], ['Airports', '74 operational'], ['Seats', '11.7 Lakh+']] },
  ];

  infraGrid.innerHTML = items.map(item => `
    <div class="infra-card">
      <div class="infra-card-header">
        <div class="infra-icon">${item.icon}</div>
        <h3>${item.title}</h3>
      </div>
      <p>${item.desc}</p>
      ${item.stats.map(([l, v]) => `
        <div class="infra-stat">
          <span class="label">${l}</span>
          <span class="value">${v}</span>
        </div>
      `).join('')}
    </div>
  `).join('');
}

/* ─── MSME CARDS ──────────────────────────────────────── */
function renderMSMECards() {
  const programs = [
    { title: 'Credit Guarantee Fund Trust (CGTMSE)', desc: 'Collateral-free loans up to ₹5 Crore for MSMEs. Covers 75–85% of credit risk enabling easier bank financing.', link: 'https://www.cgtmse.in' },
    { title: 'Udyam Registration Portal', desc: 'Free online MSME registration that provides access to government subsidies, priority sector lending, and tenders.', link: 'https://udyamregistration.gov.in' },
    { title: 'PMEGP – Prime Minister Employment Generation', desc: 'Subsidy of 15–35% for setting up new micro-enterprises. Beneficiaries receive ₹10–25 Lakh for manufacturing projects.', link: 'https://www.kviconline.gov.in' },
    { title: 'ZED Certification', desc: 'Zero Defect Zero Effect certification improves product quality and gets MSMEs 10% subsidy on ZED-aligned products.', link: 'https://msme.gov.in' },
    { title: 'TReDS – Trade Receivables Discounting', desc: 'Digital platform allowing MSMEs to discount trade receivables for improved cash flow through multiple financiers.', link: 'https://treds.co.in' },
    { title: 'MSME Samadhaan – Delayed Payments Portal', desc: 'File Micro & Small Enterprise Facilitation Council (MSEFC) cases for delayed payment recovery from buyers online.', link: 'https://samadhaan.msme.gov.in' },
  ];

  msmeGrid.innerHTML = programs.map((p, i) => `
    <div class="msme-card">
      <div class="msme-num">0${i + 1}</div>
      <div class="msme-content">
        <h3>${p.title}</h3>
        <p>${p.desc}</p>
        <a class="msme-link" href="${p.link}" target="_blank" rel="noopener">Visit Portal ↗</a>
      </div>
    </div>
  `).join('');
}

/* ─── FILTER & SEARCH ─────────────────────────────────── */
function setupFilters() {
  document.getElementById('filterChips').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    activeCategory = chip.dataset.cat;
    renderSchemes(allSchemes);
  });
}

function setupSort() {
  sortSelect.addEventListener('change', () => renderSchemes(allSchemes));
}

function triggerSearch() {
  activeSearch = document.getElementById('globalSearch').value.trim().toLowerCase();
  // Scroll to schemes section
  document.getElementById('schemes').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => renderSchemes(allSchemes), 400);
}

// Also allow searching from hero on input change
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('globalSearch');
  input.addEventListener('input', () => {
    activeSearch = input.value.trim().toLowerCase();
    if (activeSearch.length > 2 || activeSearch.length === 0) {
      renderSchemes(allSchemes);
    }
  });
});

function filterByCategory(schemes, cat) {
  if (cat === 'all') return schemes;
  return schemes.filter(s => s.category === cat);
}

function filterBySearch(schemes, query) {
  if (!query) return schemes;
  return schemes.filter(s =>
    s.title.toLowerCase().includes(query) ||
    s.ministry.toLowerCase().includes(query) ||
    s.description.toLowerCase().includes(query) ||
    (s.category || '').toLowerCase().includes(query)
  );
}

function sortSchemes(schemes, mode) {
  const arr = [...schemes];
  if (mode === 'az') arr.sort((a, b) => a.title.localeCompare(b.title));
  if (mode === 'za') arr.sort((a, b) => b.title.localeCompare(a.title));
  if (mode === 'ministry') arr.sort((a, b) => a.ministry.localeCompare(b.ministry));
  return arr;
}

/* ─── UTILS ───────────────────────────────────────────── */
function showLoading(show) {
  loadingEl.style.display = show ? 'block' : 'none';
}

function updateCount(n) {
  const count = n !== undefined ? n : allSchemes.length;
  countEl.textContent = `${count} scheme${count !== 1 ? 's' : ''}`;
  statSchemesEl.textContent = allSchemes.length + '+';
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function guessCategory(name, tags) {
  const n = (name + ' ' + (Array.isArray(tags) ? tags.join(' ') : '')).toLowerCase();
  if (n.includes('startup') || n.includes('entrepreneur') || n.includes('innovation') || n.includes('incubat')) return 'startup';
  if (n.includes('msme') || n.includes('micro') || n.includes('small') || n.includes('medium')) return 'msme';
  if (n.includes('infrastructure') || n.includes('highway') || n.includes('broadband') || n.includes('telecom') || n.includes('railway') || n.includes('airport') || n.includes('port')) return 'infrastructure';
  if (n.includes('digital') || n.includes('cyber') || n.includes('technology') || n.includes('it ') || n.includes('software')) return 'digital';
  if (n.includes('rural') || n.includes('village') || n.includes('gram') || n.includes('agriculture') || n.includes('farm')) return 'rural';
  if (n.includes('export') || n.includes('trade') || n.includes('commerce') || n.includes('foreign')) return 'export';
  return 'startup';
}

function getCategoryIcon(cat) {
  const icons = { startup: '🚀', msme: '🏭', infrastructure: '🏗️', digital: '💻', rural: '🌾', export: '🌍' };
  return icons[cat] || '📋';
}

/* ─── HAMBURGER ───────────────────────────────────────── */
function setupHamburger() {
  const btn = document.getElementById('hamburger');
  const menu = document.getElementById('mobileMenu');
  btn.addEventListener('click', () => {
    menu.classList.toggle('open');
  });
}

function closeMobile() {
  document.getElementById('mobileMenu').classList.remove('open');
}

/* ─── FALLBACK DATA ───────────────────────────────────── */
const FALLBACK_SCHEMES = [
  {
    id: '1', icon: '🚀', category: 'startup',
    title: 'Startup India Seed Fund Scheme',
    ministry: 'DPIIT, Ministry of Commerce',
    description: 'Provides financial assistance to startups for proof of concept, prototype development, product trials, market entry and commercialization. Up to ₹20 Lakh for validation and ₹50 Lakh for commercialization.',
    beneficiary: 'DPIIT Recognized Startups',
    status: 'Active', deadline: 'Rolling Applications',
    funding: '₹945 Crore total corpus',
    link: 'https://www.startupindia.gov.in/content/sif/en/startup-india-seed-fund-scheme.html',
  },
  {
    id: '2', icon: '🏭', category: 'msme',
    title: 'Credit Guarantee Fund Trust for Micro & Small Enterprises',
    ministry: 'Ministry of MSME',
    description: 'Collateral-free credit facility for micro and small enterprises. Provides guarantee cover of up to 85% of credit facility for loans up to ₹2 Crore.',
    beneficiary: 'Micro & Small Enterprises',
    status: 'Active', deadline: 'Ongoing',
    funding: 'Up to ₹5 Crore guarantee',
    link: 'https://www.cgtmse.in',
  },
  {
    id: '3', icon: '💻', category: 'digital',
    title: 'Digital India Programme',
    ministry: 'Ministry of Electronics & IT (MeitY)',
    description: 'Vision to transform India into a digitally empowered society and knowledge economy. Covers digital infrastructure, digital services delivery, and digital literacy.',
    beneficiary: 'All Citizens & Businesses',
    status: 'Active', deadline: 'Ongoing',
    funding: '₹14,903 Crore outlay',
    link: 'https://www.digitalindia.gov.in',
  },
  {
    id: '4', icon: '🏗️', category: 'infrastructure',
    title: 'Production Linked Incentive (PLI) Scheme',
    ministry: 'Multiple Ministries',
    description: 'Incentivizes domestic manufacturing and attracts large investments across 14 key sectors including mobile phones, APIs, textiles, food processing, and telecom equipment.',
    beneficiary: 'Domestic Manufacturers',
    status: 'Active', deadline: 'Sector-wise',
    funding: '₹1.97 Lakh Crore incentive',
    link: 'https://www.investindia.gov.in/pli',
  },
  {
    id: '5', icon: '🌾', category: 'rural',
    title: 'PM Formalisation of Micro Food Processing Enterprises (PMFME)',
    ministry: 'Ministry of Food Processing Industries',
    description: 'Provides financial, technical and business support for upgradation of existing micro food processing enterprises to make them formal and competitive.',
    beneficiary: 'Micro Food Processing Units',
    status: 'Active', deadline: '2025–26',
    funding: '₹10,000 Crore (60% GOI, 40% State)',
    link: 'https://mofpi.gov.in/pmfme',
  },
  {
    id: '6', icon: '🌍', category: 'export',
    title: 'Interest Equalisation Scheme on Pre & Post Shipment Rupee Export Credit',
    ministry: 'Ministry of Commerce & Industry',
    description: 'Provides interest equalisation of 3% for MSME manufacturers and 2% for all exporters on specified HS Code products to improve export competitiveness.',
    beneficiary: 'MSME Exporters',
    status: 'Active', deadline: 'March 2024 (extendable)',
    link: 'https://commerce.gov.in',
  },
  {
    id: '7', icon: '🚀', category: 'startup',
    title: 'Fund of Funds for Startups (FFS)',
    ministry: 'DPIIT / SIDBI',
    description: 'Government of India has set up a ₹10,000 Crore Fund of Funds for Startups to help startups gain access to domestic capital.',
    beneficiary: 'DPIIT Recognized Startups',
    status: 'Active', deadline: 'Rolling',
    funding: '₹10,000 Crore corpus',
    link: 'https://www.sidbi.in',
  },
  {
    id: '8', icon: '🏭', category: 'msme',
    title: 'Prime Minister Employment Generation Programme (PMEGP)',
    ministry: 'Ministry of MSME / KVIC',
    description: 'Credit-linked subsidy programme for generation of employment opportunities through establishment of micro-enterprises in rural and urban areas.',
    beneficiary: 'Entrepreneurs above 18 years',
    status: 'Active', deadline: 'Ongoing',
    funding: 'Up to ₹25 Lakh (Mfg), ₹10 Lakh (Services)',
    link: 'https://www.kviconline.gov.in',
  },
  {
    id: '9', icon: '💻', category: 'digital',
    title: 'Meity Startup Hub (MSH)',
    ministry: 'Ministry of Electronics & IT (MeitY)',
    description: 'Central nodal hub to catalyze the T-startup ecosystem with the aim to double the number of tech startups. Provides funding, mentoring and international exposure.',
    beneficiary: 'Technology Startups',
    status: 'Active', deadline: 'Rolling',
    link: 'https://msh.meity.gov.in',
  },
  {
    id: '10', icon: '🏗️', category: 'infrastructure',
    title: 'National Infrastructure Pipeline (NIP)',
    ministry: 'Ministry of Finance',
    description: 'India's infrastructure investment plan of ₹111 Lakh Crore over 2020–2025 covering energy, roads, railways, urban infrastructure and digital connectivity.',
    beneficiary: 'Developers & Investors',
    status: 'Active', deadline: 'FY 2025',
    funding: '₹111 Lakh Crore pipeline',
    link: 'https://www.infraprojects.gov.in',
  },
  {
    id: '11', icon: '🌾', category: 'rural',
    title: 'Deen Dayal Upadhyaya Grameen Kaushalya Yojana (DDU-GKY)',
    ministry: 'Ministry of Rural Development',
    description: 'Skill training for rural youth between 15–35 years with guaranteed placement. Covers full training cost and provides post-placement support.',
    beneficiary: 'Rural Youth (15–35 years)',
    status: 'Active', deadline: 'Ongoing',
    link: 'https://ddugky.gov.in',
  },
  {
    id: '12', icon: '🌍', category: 'export',
    title: 'Market Access Initiative (MAI) Scheme',
    ministry: 'Ministry of Commerce & Industry',
    description: 'Financial assistance for export promotion activities on focus countries and sectors. Covers studies, publicity, participation in international exhibitions.',
    beneficiary: 'Export Promotion Bodies & MSMEs',
    status: 'Active', deadline: 'Annual',
    link: 'https://commerce.gov.in',
  },
];