// Short-lived calculation cache: discarded after each synchronous render.
let adminRenderMemo = null;
let adminRenderDay = "";
let adminRenderRevision = 0;
const adminRenderedViews = new Map();
const adminViennaDateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });
let employeeWorkPage = 0;
let employeeWorkPageFilter = "";

function memoizedAdminCalculation(key, calculate) {
  if (!adminRenderMemo) return calculate();
  if (!adminRenderMemo.has(key)) adminRenderMemo.set(key, calculate());
  return adminRenderMemo.get(key);
}

function withAdminRenderCache(render) {
  if (adminRenderMemo) return render();
  adminRenderMemo = new Map();
  adminRenderDay = adminViennaDateFormatter.format(new Date());
  try { return render(); }
  finally { adminRenderMemo = null; adminRenderDay = ""; }
}

function employeePanelNeeded(id) {
  const element = document.getElementById(id);
  return Boolean(element && !element.closest(".employee-section-hidden, .work-entry-subsection-hidden, [hidden]"));
}

function workLogPageSlice(rows, page = 0, size = 50) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const index = Math.max(0, Math.min(pages - 1, page));
  return { rows: rows.slice(index * size, (index + 1) * size), page: index, pages, total: rows.length,
    from: rows.length ? index * size + 1 : 0, to: Math.min(rows.length, (index + 1) * size) };
}

// Keep persisted category identifiers stable for historical logs and older tabs.
function workActivityCategoryLabel(category) {
  const value = String(category || "Ostalo");
  return ["ostalo", "druge aktivnosti"].includes(value.trim().toLowerCase()) ? "Druge aktivnosti" : value;
}

const stages = ["Novi lead", "Kvalifikovan", "Poziv zakazan", "Ponuda poslata", "Zatvoren"];
const roles = ["Scenarista", "Snimatelj", "Editor", "Media buyer", "SMM"];
const leadSlaHours = 24;
const clientLeadSlaHours = 48;
const employeeAbsenceTypes = ["Godišnji odmor", "Kolektivni odmor", "Bolovanje", "Poklon dan", "Slobodan dan", "Slobodno za prekovremene sate"];
const employeeWorkTypes = ["Rad", "Sastanak", "Snimanje", "Administracija", "Ostalo"];
const clientLeadStatuses = ["Novi", "Kontaktiran", "Zakazan", "Dobijen", "Izgubljen"];
const clientLossReasons = ["Nema budžet", "Nije se javio", "Loš broj", "Nije fit", "Konkurencija", "Preskupo", "Nije hitno", "Odloženo", "Ostalo"];
const legacyLeadStatusMap = {
  Pozvan: "Kontaktiran",
  "Potvrđen": "Zakazan",
  "Na čekanju": "Kontaktiran",
};
const packageConfig = {
  Starter: { price: 997, months: 3 },
  Business: { price: 1497, months: 6 },
  Enterprise: { price: 1997, months: 6 },
  Custom: { price: 0, months: 3 },
};
const starterClientNames = new Set(["Marketizo Digital", "Dental Studio Wien", "Auto Detailing Zagreb", "Physio Klinik München", "Beauty Laser Beograd"]);

const defaultEmployeeProfiles = [
  {
    id: "emp-miljan",
    name: "Miljan Marinjes",
    email: "miljan@marketizo.local",
    password: "",
    position: "Founder / Strategija",
    startDate: "2023-07-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: true,
    leaderId: "",
    status: "Aktivan",
  },
  {
    id: "emp-ivana",
    name: "Ivana Marinjes",
    email: "ivana@marketizo.local",
    password: "",
    position: "Co-founder / Operativa",
    startDate: "2023-07-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: true,
    leaderId: "",
    status: "Aktivan",
  },
  {
    id: "emp-aleksandar",
    name: "Aleksandar Bugarin",
    email: "aleksandar@marketizo.local",
    password: "",
    position: "Scenarista",
    startDate: "2026-01-15",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: false,
    leaderId: "emp-ivana",
    status: "Aktivan",
  },
  {
    id: "emp-luka",
    name: "Luka Cvorovic",
    email: "luka@marketizo.local",
    password: "",
    position: "Editor",
    startDate: "2026-02-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: false,
    leaderId: "emp-ivana",
    status: "Aktivan",
  },
  {
    id: "emp-nikola",
    name: "Nikola Marjanovic",
    email: "nikola@marketizo.local",
    password: "",
    position: "Editor",
    startDate: "2026-03-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: false,
    leaderId: "emp-ivana",
    status: "Aktivan",
  },
];

const starterData = {
  clients: [
    {
      id: crypto.randomUUID(),
      name: "Marketizo Digital",
      niche: "Interni marketing i prodaja",
      country: "Austrija",
      status: "Interni",
      revenue: 0,
      leads: 0,
      cpl: 0,
      owner: "Miljan / Ivana",
      team: "Marketizo tim",
      package: "Internal Growth",
      contactName: "Miljan i Ivana",
      contactPhone: "+4368181144747",
      whatsapp: "+4368181144747",
      billingDay: 1,
      paymentStatus: "Interno",
      invoiceStatus: "Nije potrebno",
      paymentMethod: "Firma",
      contractMonths: 0,
      startDate: "2026-07-05",
      metaPageId: "",
      metaFormId: "",
    },
    {
      id: crypto.randomUUID(),
      name: "Dental Studio Wien",
      niche: "Stomatologija",
      country: "Austrija",
      status: "Aktivan",
      revenue: 997,
      leads: 42,
      cpl: 18,
      owner: "Miljan",
      team: "Ivana, Marko, Ana",
      package: "Starter",
      contactName: "Anna Gruber",
      contactPhone: "+436601112233",
      whatsapp: "+436601112233",
      billingDay: 1,
      paymentStatus: "Plaćeno",
      invoiceStatus: "Poslat",
      paymentMethod: "Firma",
      contractMonths: 3,
      startDate: "2026-05-01",
      metaPageId: "starter_page_wien",
      metaFormId: "starter_form_implants",
    },
    {
      id: crypto.randomUUID(),
      name: "Auto Detailing Zagreb",
      niche: "Auto usluge",
      country: "Hrvatska",
      status: "Rizik",
      revenue: 1497,
      leads: 21,
      cpl: 31,
      owner: "Ivana",
      team: "Luka, Sara, Nikola",
      package: "Business",
      contactName: "Ivan Kovač",
      contactPhone: "+38591111222",
      whatsapp: "+38591111222",
      billingDay: 5,
      paymentStatus: "Kasni",
      invoiceStatus: "Poslat",
      paymentMethod: "Firma",
      contractMonths: 6,
      startDate: "2026-04-15",
      metaPageId: "starter_page_zagreb",
      metaFormId: "",
    },
    {
      id: crypto.randomUUID(),
      name: "Physio Klinik München",
      niche: "Fizioterapija",
      country: "Nemačka",
      status: "Aktivan",
      revenue: 1997,
      leads: 37,
      cpl: 24,
      owner: "Miljan",
      team: "Ivana, Luka, Ana",
      package: "Enterprise",
      contactName: "Lukas Weber",
      contactPhone: "+491701112233",
      whatsapp: "+491701112233",
      billingDay: 10,
      paymentStatus: "Plaćeno",
      invoiceStatus: "Poslat",
      paymentMethod: "Firma",
      contractMonths: 6,
      startDate: "2026-03-01",
      metaPageId: "starter_page_munich",
      metaFormId: "starter_form_physio",
    },
    {
      id: crypto.randomUUID(),
      name: "Beauty Laser Beograd",
      niche: "Estetika",
      country: "Srbija",
      status: "Onboarding",
      revenue: 997,
      leads: 12,
      cpl: 22,
      owner: "Ivana",
      team: "Marko, Sara, Nikola",
      package: "Starter",
      contactName: "Jelena Simić",
      contactPhone: "+381641234567",
      whatsapp: "+381641234567",
      billingDay: 15,
      paymentStatus: "Nije plaćeno",
      invoiceStatus: "Nije poslat",
      paymentMethod: "Keš",
      contractMonths: 3,
      startDate: "2026-06-20",
      metaPageId: "",
      metaFormId: "",
    },
  ],
  deals: [
    { id: crypto.randomUUID(), name: "Orthodontie Graz", country: "Austrija", value: 3000, stage: "Poziv zakazan", note: "Traži 40+ leadova mesečno." },
    { id: crypto.randomUUID(), name: "Roofing Stuttgart", country: "Nemačka", value: 4200, stage: "Ponuda poslata", note: "Visok ticket, treba case study." },
    { id: crypto.randomUUID(), name: "Salon Novi Sad", country: "Srbija", value: 1600, stage: "Kvalifikovan", note: "Budžet potvrđen, čeka termin." },
    { id: crypto.randomUUID(), name: "Dent Zagreb", country: "Hrvatska", value: 2500, stage: "Novi lead", note: "Došao preko preporuke." },
    { id: crypto.randomUUID(), name: "Reha Wien", country: "Austrija", value: 3500, stage: "Zatvoren", note: "Onboarding sledeće nedelje." },
  ],
  tasks: [
    { id: crypto.randomUUID(), role: "Scenarista", client: "Dental Studio Wien", title: "3 hook-a za implant kampanju", due: "Danas", priority: "Visok" },
    { id: crypto.randomUUID(), role: "Snimatelj", client: "Beauty Laser Beograd", title: "Plan snimanja za tretmane", due: "Sutra", priority: "Srednji" },
    { id: crypto.randomUUID(), role: "Editor", client: "Physio Klinik München", title: "Reels paket 2/8", due: "Danas", priority: "Visok" },
    { id: crypto.randomUUID(), role: "Media buyer", client: "Auto Detailing Zagreb", title: "Nova ad grupa za lead kampanju", due: "Danas", priority: "Visok" },
    { id: crypto.randomUUID(), role: "SMM", client: "Dental Studio Wien", title: "Zakazati 6 objava", due: "Petak", priority: "Srednji" },
    { id: crypto.randomUUID(), role: "Editor", client: "Auto Detailing Zagreb", title: "Before/after montaža", due: "Četvrtak", priority: "Srednji" },
  ],
  leads: [
    {
      id: crypto.randomUUID(),
      client: "Dental Studio Wien",
      name: "Anna Gruber",
      phone: "+436601112233",
      service: "Implant konsultacija",
      source: "Facebook Lead Form",
      status: "Novi",
      priority: "Visok",
      createdAt: "2026-07-05T09:20:00+02:00",
      calledAt: null,
      note: "Želi termin ove nedelje.",
    },
    {
      id: crypto.randomUUID(),
      client: "Auto Detailing Zagreb",
      name: "Ivan Kovač",
      phone: "+38591111222",
      service: "Keramička zaštita",
      source: "Instagram Lead Form",
      status: "Novi",
      priority: "Visok",
      createdAt: "2026-07-04T11:40:00+02:00",
      calledAt: null,
      note: "Pitao za cenu i slobodan termin.",
    },
    {
      id: crypto.randomUUID(),
      client: "Physio Klinik München",
      name: "Lukas Weber",
      phone: "+491701112233",
      service: "Bol u leđima",
      source: "Facebook Lead Form",
      status: "Kontaktiran",
      priority: "Srednji",
      createdAt: "2026-07-05T08:10:00+02:00",
      calledAt: "2026-07-05T10:05:00+02:00",
      note: "Čeka potvrdu termina.",
    },
    {
      id: crypto.randomUUID(),
      client: "Beauty Laser Beograd",
      name: "Jelena Simić",
      phone: "+381641234567",
      service: "Laser tretman",
      source: "Instagram Lead Form",
      status: "Zakazan",
      priority: "Srednji",
      createdAt: "2026-07-03T16:30:00+02:00",
      calledAt: "2026-07-03T17:00:00+02:00",
      note: "Termin zakazan za utorak.",
    },
  ],
  teamMembers: [
    { id: crypto.randomUUID(), client: "Balkan Express", name: "Milan Cujić", role: "Prodaja", phone: "", email: "" },
    { id: crypto.randomUUID(), client: "Grünwand", name: "Recepcija", role: "Recepcija", phone: "", email: "" },
  ],
  employees: defaultEmployeeProfiles,
  employeeAbsences: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-aleksandar",
      type: "Godišnji odmor",
      startDate: "2026-07-20",
      endDate: "2026-07-24",
      note: "Odobren godišnji odmor.",
      status: "Odobreno",
    },
    {
      id: crypto.randomUUID(),
      employeeId: "emp-luka",
      type: "Bolovanje",
      startDate: "2026-07-08",
      endDate: "2026-07-09",
      note: "Evidentirano bolovanje.",
      status: "Evidentirano",
    },
  ],
  employeeWorkLogs: [
    { id: crypto.randomUUID(), employeeId: "emp-ivana", date: "2026-07-06", hours: 8, type: "Rad", note: "Operativa i klijenti", locked: true, submittedAt: "2026-07-06T18:00:00+02:00" },
    { id: crypto.randomUUID(), employeeId: "emp-aleksandar", date: "2026-07-06", hours: 7.5, type: "Rad", note: "Scenarija", locked: true, submittedAt: "2026-07-06T18:00:00+02:00" },
    { id: crypto.randomUUID(), employeeId: "emp-luka", date: "2026-07-06", hours: 8, type: "Rad", note: "Editovanje", locked: true, submittedAt: "2026-07-06T18:00:00+02:00" },
  ],
  employeeDocuments: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-ivana",
      month: "2026-07",
      type: "Platna lista / Lohnzettel",
      fileName: "lohnzettel-jul.pdf",
      note: "Dokument za jul.",
      uploadedBy: "Admin",
      uploadedAt: "2026-07-07T10:00:00+02:00",
    },
  ],
  employeeLateRecords: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-luka",
      date: "2026-07-06",
      minutes: 12,
      reason: "Kašnjenje na jutarnji sastanak.",
      createdAt: "2026-07-06T09:15:00+02:00",
    },
  ],
  employeeGoals: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-aleksandar",
      title: "Scenarija za aktivne klijente",
      target: "20 završenih scenarija",
      startDate: "2026-07-01",
      endDate: "2026-07-31",
      progress: 45,
      status: "U toku",
      note: "Prati se kroz nedeljne zadatke.",
    },
  ],
  employeeOneOnOnes: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-luka",
      date: "2026-07-05",
      title: "1:1 razvoj editora",
      note: "Fokus na brže završavanje prve verzije i jasnije update-e.",
      createdBy: "Admin",
      visibleToEmployee: true,
    },
  ],
  employeeReports: [
    {
      id: crypto.randomUUID(),
      employeeId: "emp-aleksandar",
      recipientId: "emp-ivana",
      date: "2026-07-06",
      title: "Dnevni izveštaj",
      positive: "Završena dva scenarija.",
      negative: "Kasnio feedback od klijenta.",
      note: "Treba potvrda za novi hook.",
      createdAt: "2026-07-06T18:10:00+02:00",
    },
  ],
  companyPlans: [
    {
      id: crypto.randomUUID(),
      date: "2026-07-15",
      title: "Webinar plan",
      note: "Priprema sledećeg webinara i cilj za nove klijente.",
      type: "Bitni datumi",
      createdAt: "2026-07-07T10:00:00+02:00",
    },
  ],
  notifications: [],
  backup: {
    lastDownloadedAt: "",
    recommendedLocation: "Google Drive / Marketizo Backups",
  },
};

const importedClients = [
  ["Balkan Express", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Grünwand", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Mikrohaus", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Mladen Zivkovic", "Business", "Poslat", "Nije plaćeno", "Firma"],
  ["Srpska Skola", "Starter", "Nije poslat", "Nije plaćeno", "Keš"],
  ["Restoran Dinar", "Business", "Nije poslat", "Nije plaćeno", "Keš"],
  ["Mtel", "Business", "Poslat", "Nije plaćeno", "Firma"],
  ["Kinng Grill", "Business", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Pizzeria Preferita", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Lav Sala", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Marko Lon Cars", "Business", "Nije poslat", "Nije plaćeno", "Firma"],
  ["XXXL Restoran", "Enterprise", "Poslat", "Nije plaćeno", "Firma"],
  ["Natasa Beauty", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Ivica Kljajic", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Zlatno Ćoše", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Posch Graben", "Enterprise", "Poslat", "Plaćeno", "Firma"],
  ["Silvija Lalic", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Bäckerei Martini", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Edin Dizdarevic", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Ana Imhotep", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Alen Bilalic", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Edison Pasic", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Vlado Kamp", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Nikonina Foto", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Violeta Djuric", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Danilo Mitic", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Lilijana Rakita", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Isopur GmbH", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Pro Bike", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Skinfinity", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Nina Pure Skin", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Laci Debljak", "Enterprise", "Nije poslat", "Nije plaćeno", "Firma"],
  ["FR Foto Vladimir", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Stevo - Roditelji i deca", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Verina", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Nemanja Bager", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["Attar Parfemi", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
  ["A - Street", "Starter", "Nije poslat", "Nije plaćeno", "Firma"],
];

let state = loadState();
let onlineHydrationComplete = window.location.protocol === "file:";

function applyAugust2026FinanceCorrections() {
  state.backup = state.backup || {};
  if (state.backup.august2026FinanceCorrected) return false;

  const monthKey = "2026-08";
  const findClient = (...names) => state.clients.find((client) =>
    names.some((name) => client.name.trim().toLowerCase() === name.toLowerCase())
  );
  const updateInvoice = (names, values) => {
    const client = findClient(...names);
    if (!client) return;
    client.invoices = client.invoices || {};
    client.invoices[monthKey] = {
      ...(client.invoices[monthKey] || {}),
      ...values,
    };
  };

  const marko = findClient("Marko Lon Cars", "Marko Cars");
  if (marko) {
    marko.package = "Custom";
    marko.revenue = 1897;
  }

  const dinar = findClient("Restoran Dinar", "Dinar");
  if (dinar) {
    dinar.package = "Custom";
    dinar.revenue = 497;
  }

  [
    ["XXXL Restoran"],
    ["Ivica Kljajic"],
    ["Danilo Mitic", "Danilo Muzicar"],
    ["Isopur GmbH"],
    ["Pro Bike", "ProBike"],
    ["Laci Debljak"],
    ["POSCH Graben", "Posch Graben"],
    ["Silvija Lalic"],
    ["Marko Lon Cars", "Marko Cars"],
  ].forEach((names) => updateInvoice(names, {
    invoiceStatus: "Poslat",
    paymentStatus: "Plaćeno",
    paidAt: "2026-08-26T00:00:00.000Z",
  }));

  updateInvoice(["Attar Parfemi"], {
    invoiceStatus: "Poslat",
    paymentStatus: "Plaćeno",
    paidAt: "2026-07-31T00:00:00.000Z",
    note: "Plaćeno u julu za avgust",
  });

  updateInvoice(["Violeta Djuric", "Violeta Đurić"], {
    invoiceStatus: "Poslat",
    paymentStatus: "Delimično",
    paidAmount: 600,
    note: "Uplaćeno 600 €",
  });

  [
    ["Restoran Dinar", "Dinar"],
    ["FR Foto Vladimir", "FR Foto"],
    ["Stevo - Roditelji i deca", "Stevo"],
    ["Lilijana Rakita", "Ljilja Rakita"],
    ["Zlatno Ćoše", "Zlatno Cose"],
    ["A-Street", "A - Street"],
    ["Sandra HIFU"],
    ["SSG Reinigung"],
    ["Der Fleischer am Eck"],
  ].forEach((names) => updateInvoice(names, { paymentStatus: "Nije plaćeno" }));

  state.backup.august2026FinanceCorrected = true;
  return true;
}

function applyAugust2026ClickUpInvoiceSyncV2() {
  state.backup = state.backup || {};
  if (state.backup.august2026ClickUpInvoiceSyncV2) return false;

  const monthKey = "2026-08";
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const findClient = (...names) => (state.clients || []).find((client) =>
    names.some((name) => normalize(client.name) === normalize(name))
  );
  const syncInvoice = (names, amount, invoiceStatus, paymentStatus, extra = {}) => {
    const client = findClient(...names);
    if (!client) return;
    client.invoices = client.invoices || {};
    client.invoices[monthKey] = {
      paymentMethod: client.paymentMethod || "Firma",
      sentAt: invoiceStatus === "Poslat" ? "2026-08-26T00:00:00.000Z" : "",
      paidAt: paymentStatus === "Plaćeno" ? "2026-08-26T00:00:00.000Z" : "",
      ...(client.invoices[monthKey] || {}),
      amount,
      invoiceStatus,
      paymentStatus,
      ...extra,
    };
  };

  [
    [["Mtel"], 1497],
    [["Mikrohaus", "Grünwand", "Grunwand", "Mikrohaus / Grünwand"], 1997],
    [["Balkan Express"], 497],
    [["Mladen Zivkovic", "Mladen Živković"], 1567],
    [["XXXL Restoran"], 1997],
    [["Ivica Kljajic", "Ivica Kljajić"], 1997],
    [["Danilo Mitic", "Danilo Muzicar", "Danilo Mužičar"], 1997],
    [["Isopur GmbH"], 1997],
    [["Pro Bike", "ProBike"], 1997],
    [["Laci Debljak"], 1997],
    [["POSCH Graben", "Posch Graben"], 1997],
    [["Silvija Lalic", "Silvija Lalić"], 997],
    [["Marko Lon Cars", "Marko Cars"], 1897],
  ].forEach(([names, amount]) => syncInvoice(names, amount, "Poslat", "Plaćeno"));

  [
    [["Lilijana Rakita", "Ljilja Rakita"], 1997],
    [["Zlatno Ćoše", "Zlatno Cose"], 1997],
    [["A-Street", "A - Street"], 997],
    [["Sandra HIFU"], 1997],
    [["Restoran Dinar", "Dinar"], 500],
    [["SSG Reinigung"], 1997],
  ].forEach(([names, amount]) => syncInvoice(names, amount, "Poslat", "Nije plaćeno"));

  syncInvoice(["Violeta Djuric", "Violeta Đurić"], 1997, "Poslat", "Delimično", {
    paidAmount: 600,
    note: "Uplaćeno 600 €",
  });
  syncInvoice(["Stevo - Roditelji i deca", "Stevo"], 997, "Nije poslat", "Plaćeno");
  syncInvoice(["Attar Parfemi"], 997, "Nije poslat", "Plaćeno", {
    paidAt: "2026-07-31T00:00:00.000Z",
    note: "Plaćeno u julu za avgust",
  });
  syncInvoice(["FR Foto Vladimir", "FR Foto"], 997, "Nije poslat", "Nije plaćeno");
  syncInvoice(["Der Fleischer am Eck"], 997, "Nije poslat", "Nije plaćeno");

  state.backup.august2026ClickUpInvoiceSyncV2 = true;
  return true;
}

function applyMonthlyInvoiceRostersV5() {
  state.backup = state.backup || {};
  if (state.backup.monthlyInvoiceRostersV5) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const findClient = (...names) => (state.clients || []).find((client) =>
    names.some((name) => normalize(client.name) === normalize(name))
  );
  if (!findClient("Der Fleischer am Eck")) {
    state.clients.push(withLoginDefaults({
      id: crypto.randomUUID(), name: "Der Fleischer am Eck", package: "Starter", revenue: 997,
      country: "Austrija", status: "Neaktivan", startDate: "2026-08-01", contractMonths: 3,
      billingDay: 1, paymentMethod: "Firma", invoiceStatus: "Nije poslat",
      paymentStatus: "Nije plaćeno", invoices: {},
    }));
  }
  const ensureRoster = (monthKey, roster) => {
    const includedIds = new Set();
    roster.forEach((names) => {
      const client = findClient(...names);
      if (!client) return;
      includedIds.add(client.id);
      client.invoices = client.invoices || {};
      client.invoices[monthKey] = {
        invoiceStatus: "Nije poslat",
        paymentStatus: "Nije plaćeno",
        paymentMethod: client.paymentMethod || "Firma",
        sentAt: "",
        paidAt: "",
        amount: Number(client.revenue || 0),
        ...(client.invoices[monthKey] || {}),
      };
    });
    (state.clients || []).forEach((client) => {
      if (!includedIds.has(client.id) && client.invoices) delete client.invoices[monthKey];
    });
  };

  ensureRoster("2026-08", [
    ["Mtel"], ["Mikrohaus", "Grünwand", "Grunwand", "Mikrohaus / Grünwand"], ["Balkan Express"],
    ["Mladen Zivkovic", "Mladen Živković"], ["XXXL Restoran"], ["Ivica Kljajic", "Ivica Kljajić"],
    ["Danilo Mitic", "Danilo Muzicar", "Danilo Mužičar"], ["Lilijana Rakita", "Ljilja Rakita"],
    ["Isopur GmbH"], ["Violeta Djuric", "Violeta Đurić"], ["Pro Bike", "ProBike"], ["Laci Debljak"],
    ["POSCH Graben", "Posch Graben"], ["Silvija Lalic", "Silvija Lalić"],
    ["Stevo - Roditelji i deca", "Stevo"], ["Zlatno Ćoše", "Zlatno Cose"], ["A-Street", "A - Street"],
    ["Sandra HIFU"], ["Restoran Dinar", "Dinar"], ["Marko Lon Cars", "Marko Cars"],
    ["FR Foto Vladimir", "FR Foto"], ["SSG Reinigung"], ["Attar Parfemi"], ["Der Fleischer am Eck"],
  ]);

  ensureRoster("2026-09", [
    ["Mladen Zivkovic", "Mladen Živković"], ["FR Foto Vladimir", "FR Foto"], ["POSCH Graben", "Posch Graben"],
    ["Isopur GmbH"], ["Milos Erdbewegung", "Miloš Erdbewegung"], ["Hand2Hand"], ["Ukus Homolja"],
    ["Verina Administracija", "Verina"], ["Nemanja Bager - Avgust", "Nemanja Bager"],
    ["Stevo - Roditelji i deca", "Stevo"], ["Vlado Camp", "Vlado Kamp"], ["Ana Imhotep"],
    ["Natasa Komsetikpraxis", "Natasa Kosmetikpraxis", "Nataša Kosmetikpraxis", "Natasa Beauty"],
    ["Edin Dizdarevic", "Edin Dizdarević"], ["Attar Parfemi"], ["Marko Lon Cars", "Marko Cars"],
    ["SSG Reinigung"], ["ReinDaheim"], ["Restoran Dinar", "Dinar"], ["Sandra HIFU"],
    ["A-Street", "A - Street"], ["Laci Debljak"], ["Pro Bike", "ProBike"],
    ["Ivica Kljajic", "Ivica Kljajić"], ["Danilo Mitic", "Danilo Muzicar", "Danilo Mužičar"],
    ["Balkan Express"], ["Mikrohaus", "Grünwand", "Grunwand", "Mikrohaus / Grünwand"], ["Mtel"],
    ["Silvija Lalic", "Silvija Lalić"], ["Violeta Djuric", "Violeta Đurić"],
    ["Lilijana Rakita", "Ljilja Rakita"], ["Zlatno Ćoše", "Zlatno Cose"], ["XXXL Restoran"],
  ]);
  state.backup.monthlyInvoiceRostersV5 = true;
  return true;
}

function applyMikrohausSeptemberInvoiceV1() {
  state.backup = state.backup || {};
  if (state.backup.mikrohausSeptemberInvoiceV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const client = (state.clients || []).find((item) => normalize(item.name) === "mikrohaus");
  if (!client) return false;
  client.invoices = client.invoices || {};
  client.invoices["2026-09"] = {
    invoiceStatus: "Nije poslat",
    paymentStatus: "Nije plaćeno",
    paymentMethod: client.paymentMethod || "Firma",
    sentAt: "",
    paidAt: "",
    amount: Number(client.revenue || 0),
    ...(client.invoices["2026-09"] || {}),
  };
  state.backup.mikrohausSeptemberInvoiceV1 = true;
  return true;
}

function applySladjan2026BalanceCorrections() {
  state.backup = state.backup || {};
  if (state.backup.sladjan2026BalancesCorrected) return false;
  const employee = (state.employees || []).find((item) =>
    String(item.name || "").trim().toLowerCase().replace(/[đ]/g, "dj") === "sladjan simic"
  );
  if (!employee) return false;
  employee.openingHourBalance = 0;
  employee.openingBalanceMonth = "2025-12";
  employee.monthlyBalanceOverrides = {
    ...(employee.monthlyBalanceOverrides || {}),
    "2026-01": 2.5,
    "2026-02": 1.5,
    "2026-03": 3.5,
    "2026-04": 0,
    "2026-05": 0,
    "2026-06": -2,
    "2026-07": 1.5,
    "2026-08": -0.5,
  };
  state.backup.sladjan2026BalancesCorrected = true;
  return true;
}

function applyHazim2026ActualsV1() {
  state.backup = state.backup || {};
  if (state.backup.hazim2026ActualsV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const employee = (state.employees || []).find((item) => normalize(item.name) === "hazim hadzic");
  if (!employee) return false;

  employee.weeklyHours = 30;
  employee.weeklyHoursByMonth = {
    ...(employee.weeklyHoursByMonth || {}),
    "2026-01": 20,
    "2026-02": 20,
    "2026-03": 20,
    "2026-04": 20,
    "2026-05": 20,
    "2026-06": 20,
    "2026-07": 30,
    "2026-08": 30,
  };
  employee.monthlyAbsenceDays = {
    ...(employee.monthlyAbsenceDays || {}),
    "2026-04": { "Godišnji odmor": 4 },
    "2026-05": { "Poklon dan": 1 },
    "2026-06": { "Godišnji odmor": 1 },
    "2026-07": { "Godišnji odmor": 5 },
    "2026-08": { "Godišnji odmor": 5 },
  };

  const monthlyHours = {
    "2026-01": 88,
    "2026-02": 82,
    "2026-03": 82,
    "2026-04": 60,
    "2026-05": 80,
    "2026-06": 120,
    "2026-07": 108,
    "2026-08": 96,
  };
  state.employeeWorkLogs = state.employeeWorkLogs || [];
  Object.entries(monthlyHours).forEach(([monthKey, targetHours]) => {
    state.employeeWorkLogs = state.employeeWorkLogs.filter((log) => !(
      log.employeeId === employee.id && String(log.date || "").startsWith(monthKey)
      && (log.activityName === "Migracija iz ClickUp-a" || log.note === "Hazim - usklađen mesečni zbir")
    ));
    const existingHours = state.employeeWorkLogs
      .filter((log) => log.employeeId === employee.id && String(log.date || "").startsWith(monthKey))
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    const correctionHours = Math.round((targetHours - existingHours) * 100) / 100;
    if (Math.abs(correctionHours) < 0.01) return;
    const [year, month] = monthKey.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    state.employeeWorkLogs.push({
      id: `hazim-actual-${monthKey}`,
      employeeId: employee.id,
      date: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
      hours: correctionHours,
      minutes: Math.round(correctionHours * 60),
      activityId: "",
      activityName: "Prenos stvarnog mesečnog zbira",
      activityCategory: "Evidencija",
      clientId: "",
      clientName: "",
      type: "Rad",
      note: "Hazim - usklađen mesečni zbir",
      locked: true,
      submittedAt: new Date().toISOString(),
    });
  });
  state.backup.hazim2026ActualsV1 = true;
  return true;
}

function applyMilica2026ActualsV1() {
  state.backup = state.backup || {};
  if (state.backup.milica2026ActualsV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const employee = (state.employees || []).find((item) => normalize(item.name) === "milica blagojevic");
  if (!employee) return false;

  employee.startDate = "2026-07-06";
  employee.weeklyHours = 38.5;
  employee.weeklyHoursByMonth = {
    ...(employee.weeklyHoursByMonth || {}),
    "2026-07": 38.5,
    "2026-08": 38.5,
  };
  employee.monthlyAbsenceDays = {
    ...(employee.monthlyAbsenceDays || {}),
    "2026-08": { "Godišnji odmor": 7 },
  };

  state.employeeAbsences = state.employeeAbsences || [];
  const augustVacation = state.employeeAbsences.find((absence) =>
    absence.employeeId === employee.id
    && absence.type === "Godišnji odmor"
    && String(absence.startDate || "").startsWith("2026-08")
  );
  const vacationData = {
    employeeId: employee.id,
    type: "Godišnji odmor",
    startDate: "2026-08-06",
    endDate: "2026-08-14",
    note: "Milica - potvrđen godišnji odmor",
    status: "Odobreno",
  };
  if (augustVacation) Object.assign(augustVacation, vacationData);
  else state.employeeAbsences.push({ id: "milica-vacation-2026-08", ...vacationData });

  const monthlyHours = { "2026-07": 154, "2026-08": 94.5 };
  state.employeeWorkLogs = state.employeeWorkLogs || [];
  Object.entries(monthlyHours).forEach(([monthKey, targetHours]) => {
    state.employeeWorkLogs = state.employeeWorkLogs.filter((log) => !(
      log.employeeId === employee.id && String(log.date || "").startsWith(monthKey)
      && (log.activityName === "Migracija iz ClickUp-a" || log.note === "Milica - usklađen mesečni zbir")
    ));
    const existingHours = state.employeeWorkLogs
      .filter((log) => log.employeeId === employee.id && String(log.date || "").startsWith(monthKey))
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    const correctionHours = Math.round((targetHours - existingHours) * 100) / 100;
    if (Math.abs(correctionHours) < 0.01) return;
    const [year, month] = monthKey.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    state.employeeWorkLogs.push({
      id: `milica-actual-${monthKey}`,
      employeeId: employee.id,
      date: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
      hours: correctionHours,
      minutes: Math.round(correctionHours * 60),
      activityId: "",
      activityName: "Prenos stvarnog mesečnog zbira",
      activityCategory: "Evidencija",
      clientId: "",
      clientName: "",
      type: "Rad",
      note: "Milica - usklađen mesečni zbir",
      locked: true,
      submittedAt: new Date().toISOString(),
    });
  });
  state.backup.milica2026ActualsV1 = true;
  return true;
}

function applyAleksa2026ActualsV1() {
  state.backup = state.backup || {};
  if (state.backup.aleksa2026ActualsV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const employee = (state.employees || []).find((item) => normalize(item.name) === "aleksa damjanovic");
  if (!employee) return false;

  employee.weeklyHours = 38.5;
  employee.weeklyHoursByMonth = {
    ...(employee.weeklyHoursByMonth || {}),
    "2026-06": 20,
    "2026-07": 20,
    "2026-08": 38.5,
  };

  const monthlyHours = { "2026-06": 39.5, "2026-07": 91, "2026-08": 155.5 };
  state.employeeWorkLogs = state.employeeWorkLogs || [];
  Object.entries(monthlyHours).forEach(([monthKey, targetHours]) => {
    state.employeeWorkLogs = state.employeeWorkLogs.filter((log) => !(
      log.employeeId === employee.id && String(log.date || "").startsWith(monthKey)
      && (log.activityName === "Migracija iz ClickUp-a" || log.note === "Aleksa - usklađen mesečni zbir")
    ));
    const existingHours = state.employeeWorkLogs
      .filter((log) => log.employeeId === employee.id && String(log.date || "").startsWith(monthKey))
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    const correctionHours = Math.round((targetHours - existingHours) * 100) / 100;
    if (Math.abs(correctionHours) < 0.01) return;
    const [year, month] = monthKey.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    state.employeeWorkLogs.push({
      id: `aleksa-actual-${monthKey}`,
      employeeId: employee.id,
      date: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
      hours: correctionHours,
      minutes: Math.round(correctionHours * 60),
      activityId: "",
      activityName: "Prenos stvarnog mesečnog zbira",
      activityCategory: "Evidencija",
      clientId: "",
      clientName: "",
      type: "Rad",
      note: "Aleksa - usklađen mesečni zbir",
      locked: true,
      submittedAt: new Date().toISOString(),
    });
  });
  state.backup.aleksa2026ActualsV1 = true;
  return true;
}

function applyNikola2026BalanceV1() {
  state.backup = state.backup || {};
  if (state.backup.nikola2026BalanceV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const employee = (state.employees || []).find((item) => normalize(item.name) === "nikola marjanovic");
  if (!employee) return false;

  employee.weeklyHours = 38.5;
  employee.weeklyHoursByMonth = {
    ...(employee.weeklyHoursByMonth || {}),
    "2026-01": 38.5,
    "2026-02": 38.5,
    "2026-03": 38.5,
    "2026-04": 38.5,
    "2026-05": 38.5,
    "2026-06": 38.5,
    "2026-07": 38.5,
    "2026-08": 38.5,
  };

  state.employeeAbsences = state.employeeAbsences || [];
  state.employeeAbsences = state.employeeAbsences.filter((absence) => !(
    absence.employeeId === employee.id
    && absence.type === "Godišnji odmor"
    && String(absence.startDate || "").startsWith("2026-04")
  ));
  state.employeeAbsences.push({
    id: "nikola-vacation-2026-04",
    employeeId: employee.id,
    type: "Godišnji odmor",
    startDate: "2026-04-09",
    endDate: "2026-04-16",
    note: "Nikola - potvrđen godišnji odmor koji nije bio evidentiran u ClickUp-u",
    status: "Odobreno",
  });

  state.backup.nikola2026BalanceV1 = true;
  return true;
}

function applyConfirmedAbsencesV2() {
  state.backup = state.backup || {};
  if (state.backup.confirmedAbsencesV2) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const employeeId = (name) => (state.employees || []).find((employee) => normalize(employee.name) === name)?.id;
  const records = [
    ["aleksandar bugarin", "Godišnji odmor", "2026-05-11", "2026-05-15"],
    ["aleksandar bugarin", "Godišnji odmor", "2026-07-01", "2026-07-09"],
    ["aleksandar bugarin", "Godišnji odmor", "2026-06-03", "2026-06-09"],
    ["aleksandar bugarin", "Godišnji odmor", "2026-08-27", "2026-09-01"],
    ["luka cvorovic", "Godišnji odmor", "2026-08-17", "2026-08-24"],
    ["luka cvorovic", "Godišnji odmor", "2026-05-01", "2026-05-05"],
    ["luka cvorovic", "Godišnji odmor", "2025-12-30", "2026-01-05"],
    ["luka nikolic", "Godišnji odmor", "2026-06-29", "2026-07-03"],
    ["luka nikolic", "Godišnji odmor", "2026-08-05", "2026-08-18"],
    ["nikola marjanovic", "Godišnji odmor", "2026-04-09", "2026-04-16"],
    ["nikola marjanovic", "Godišnji odmor", "2026-08-03", "2026-08-14"],
    ["nikola marjanovic", "Godišnji odmor", "2025-12-04", "2025-12-09"],
    ["hazim hadzic", "Godišnji odmor", "2026-04-27", "2026-04-30"],
    ["hazim hadzic", "Godišnji odmor", "2026-06-23", "2026-06-23"],
    ["hazim hadzic", "Godišnji odmor", "2026-08-10", "2026-08-14"],
    ["hazim hadzic", "Godišnji odmor", "2026-07-13", "2026-07-17"],
    ["sladjan simic", "Poklon dan", "2026-04-14", "2026-04-14"],
    ["sladjan simic", "Godišnji odmor", "2026-08-10", "2026-08-21"],
    ["dejan klement", "Godišnji odmor", "2026-06-22", "2026-07-03"],
    ["dejan klement", "Godišnji odmor", "2025-12-09", "2025-12-18"],
  ].map(([name, type, startDate, endDate], index) => ({
    id: `confirmed-absence-${index + 1}`,
    employeeId: employeeId(name),
    type,
    startDate,
    endDate,
    note: "Potvrđeno prema evidenciji odmora",
    status: "Odobreno",
  })).filter((record) => record.employeeId);

  const affectedEmployeeIds = new Set(records.map((record) => record.employeeId));
  state.employeeAbsences = (state.employeeAbsences || []).filter((absence) => !(
    affectedEmployeeIds.has(absence.employeeId)
    && ["Godišnji odmor", "Poklon dan"].includes(absence.type)
    && ["2025", "2026"].includes(String(absence.startDate || "").slice(0, 4))
  ));
  state.employeeAbsences.push(...records);
  ["aleksandar bugarin", "luka nikolic"].forEach((name) => {
    const employee = (state.employees || []).find((item) => normalize(item.name) === name);
    if (!employee) return;
    employee.weeklyHours = 20;
    employee.weeklyHoursByMonth = Object.fromEntries(
      Object.keys(employee.weeklyHoursByMonth || {}).map((monthKey) => [monthKey, 20])
    );
  });
  state.backup.confirmedAbsencesV2 = true;
  return true;
}

function applyProductionDataCleanupV1() {
  state.backup = state.backup || {};
  if (state.backup.productionDataCleanupV1) return false;
  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const sladjan = (state.employees || []).find((employee) => normalize(employee.name) === "sladjan simic");
  const removedAbsenceIds = new Set();

  state.employeeAbsences = (state.employeeAbsences || []).filter((absence) => {
    const isSladjanTest = sladjan && absence.employeeId === sladjan.id
      && absence.startDate === "2026-08-26" && absence.endDate === "2026-08-26";
    const isStarterDemo = (
      absence.employeeId === "emp-aleksandar" && absence.startDate === "2026-07-20" && absence.endDate === "2026-07-24"
    ) || (
      absence.employeeId === "emp-luka" && absence.startDate === "2026-07-08" && absence.endDate === "2026-07-09"
    );
    if (isSladjanTest || isStarterDemo) removedAbsenceIds.add(absence.id);
    return !isSladjanTest && !isStarterDemo;
  });

  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((log) => !(
    log.date === "2026-07-06" && ["emp-ivana", "emp-aleksandar", "emp-luka"].includes(log.employeeId)
    && ["Operativa i klijenti", "Scenarija", "Editovanje"].includes(log.note)
  ));
  state.employeeLateRecords = (state.employeeLateRecords || []).filter((record) => !(
    record.employeeId === "emp-luka" && record.date === "2026-07-06" && record.minutes === 12
  ));
  state.employeeGoals = (state.employeeGoals || []).filter((goal) => !(
    goal.employeeId === "emp-aleksandar" && goal.startDate === "2026-07-01" && goal.endDate === "2026-07-31"
  ));
  state.employeeOneOnOnes = (state.employeeOneOnOnes || []).filter((note) => !(
    note.employeeId === "emp-luka" && note.date === "2026-07-05" && note.title === "1:1 razvoj editora"
  ));
  state.employeeReports = (state.employeeReports || []).filter((report) => !(
    report.employeeId === "emp-aleksandar" && report.date === "2026-07-06" && report.title === "Dnevni izveštaj"
  ));
  state.employeeDocuments = (state.employeeDocuments || []).filter((documentItem) => !(
    documentItem.employeeId === "emp-ivana" && documentItem.month === "2026-07" && documentItem.fileName === "lohnzettel-jul.pdf"
  ));
  state.companyPlans = (state.companyPlans || []).filter((plan) => !(
    plan.date === "2026-07-15" && normalize(plan.title).includes("webinar")
  ));
  state.notifications = (state.notifications || []).filter((notification) => {
    const linkedToRemovedAbsence = [...removedAbsenceIds].some((id) => String(notification.key || "").includes(id));
    const isSladjanTestNotification = sladjan && notification.targetId === sladjan.id
      && String(notification.message || "").includes("26.08.2026");
    const isAdminSladjanTestNotification = normalize(notification.message).includes("sladjan simic")
      && String(notification.message || "").includes("26.08.2026");
    return !linkedToRemovedAbsence && !isSladjanTestNotification && !isAdminSladjanTestNotification;
  });
  state.backup.productionDataCleanupV1 = true;
  return true;
}

function applyQa20260827Cleanup() {
  state.backup = state.backup || {};
  if (state.backup.qa20260827CleanupV1) return false;
  const marker = "qa-20260827";
  const containsMarker = (value) => String(value || "").toLowerCase().includes(marker);
  const qaEmployeeIds = new Set((state.employees || []).filter((item) => containsMarker(item.name) || containsMarker(item.email)).map((item) => item.id));
  const qaClientIds = new Set((state.clients || []).filter((item) => containsMarker(item.name) || containsMarker(item.loginEmail)).map((item) => item.id));
  const qaActivityIds = new Set((state.employeeActivities || []).filter((item) => containsMarker(item.name)).map((item) => item.id));

  state.employees = (state.employees || []).filter((item) => !qaEmployeeIds.has(item.id));
  state.clients = (state.clients || []).filter((item) => !qaClientIds.has(item.id));
  state.employeeActivities = (state.employeeActivities || []).filter((item) => !qaActivityIds.has(item.id));
  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !qaActivityIds.has(item.activityId) && !containsMarker(item.note) && !containsMarker(item.activityName));
  state.employeeAbsences = (state.employeeAbsences || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.note));
  state.employeeLateRecords = (state.employeeLateRecords || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.reason));
  state.employeeGoals = (state.employeeGoals || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.title) && !containsMarker(item.target));
  state.employeeRatings = (state.employeeRatings || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.comment));
  state.employeeRecognitions = (state.employeeRecognitions || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.message));
  state.employeeOneOnOnes = (state.employeeOneOnOnes || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.title) && !containsMarker(item.note));
  state.employeeReports = (state.employeeReports || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !qaActivityIds.has(item.activityId) && !containsMarker(item.note) && !containsMarker(item.activityName));
  state.notifications = (state.notifications || []).filter((item) => !qaEmployeeIds.has(item.targetId) && !containsMarker(item.key) && !containsMarker(item.title) && !containsMarker(item.message));
  state.leads = (state.leads || []).filter((item) => !containsMarker(item.client) && !containsMarker(item.name));
  state.teamMembers = (state.teamMembers || []).filter((item) => !containsMarker(item.client) && !containsMarker(item.name));
  state.backup.qa20260827CleanupV1 = true;
  return true;
}

function applyQa20260828Cleanup() {
  state.backup = state.backup || {};
  if (state.backup.qa20260828CleanupV1) return false;
  const marker = "qa-20260828";
  const containsMarker = (value) => String(value || "").toLowerCase().includes(marker);
  const qaEmployeeIds = new Set((state.employees || [])
    .filter((item) => containsMarker(item.name) || containsMarker(item.email))
    .map((item) => item.id));

  state.employees = (state.employees || []).filter((item) => !qaEmployeeIds.has(item.id));
  state.employeeLeaderAssignments = (state.employeeLeaderAssignments || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !qaEmployeeIds.has(item.leaderId));
  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.note) && !containsMarker(item.activityName));
  state.employeeAbsences = (state.employeeAbsences || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.note));
  state.employeeLateRecords = (state.employeeLateRecords || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.reason));
  state.employeeGoals = (state.employeeGoals || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.title) && !containsMarker(item.target));
  state.employeeRatings = (state.employeeRatings || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.comment) && !containsMarker(item.reviewer));
  state.employeeRecognitions = (state.employeeRecognitions || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.message) && !containsMarker(item.author));
  state.employeeOneOnOnes = (state.employeeOneOnOnes || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.title) && !containsMarker(item.note));
  state.employeeReports = (state.employeeReports || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.note) && !containsMarker(item.activityName));
  state.employeeDocuments = (state.employeeDocuments || []).filter((item) => !qaEmployeeIds.has(item.employeeId) && !containsMarker(item.fileName));
  state.notifications = (state.notifications || []).filter((item) => !qaEmployeeIds.has(item.targetId) && !containsMarker(item.key) && !containsMarker(item.title) && !containsMarker(item.message));
  state.backup.qa20260828CleanupV1 = true;
  return true;
}

function applyQa20260828CleanupV2() {
  state.backup = state.backup || {};
  if (state.backup.qa20260828CleanupV2) return false;
  const qaEmployeeId = "1b8d4f92-b91b-4469-bf17-15a6a3d1b46c";
  const containsQaMarker = (value) => {
    const text = String(value || "").toLowerCase();
    return text.includes("qa-20260828") || text.includes("qa test 20260828");
  };

  state.employees = (state.employees || []).filter((item) => item.id !== qaEmployeeId && !containsQaMarker(item.name) && !containsQaMarker(item.email));
  state.employeeLeaderAssignments = (state.employeeLeaderAssignments || []).filter((item) => item.employeeId !== qaEmployeeId && item.leaderId !== qaEmployeeId);
  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.note) && !containsQaMarker(item.activityName));
  state.employeeAbsences = (state.employeeAbsences || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.note));
  state.employeeLateRecords = (state.employeeLateRecords || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.reason));
  state.employeeGoals = (state.employeeGoals || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.title) && !containsQaMarker(item.target));
  state.employeeRatings = (state.employeeRatings || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.comment) && !containsQaMarker(item.reviewer));
  state.employeeRecognitions = (state.employeeRecognitions || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.message) && !containsQaMarker(item.author));
  state.employeeOneOnOnes = (state.employeeOneOnOnes || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.title) && !containsQaMarker(item.note));
  state.employeeReports = (state.employeeReports || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.note) && !containsQaMarker(item.activityName));
  state.employeeDocuments = (state.employeeDocuments || []).filter((item) => item.employeeId !== qaEmployeeId && !containsQaMarker(item.fileName));
  state.notifications = (state.notifications || []).filter((item) => item.targetId !== qaEmployeeId && !containsQaMarker(item.key) && !containsQaMarker(item.title) && !containsQaMarker(item.message));
  state.backup.qa20260828CleanupV2 = true;
  return true;
}

function applyEmployeeActivityCatalogV1() {
  state.backup = state.backup || {};
  if (state.backup.employeeActivityCatalogV1) return false;
  const catalog = {
    SMM: ["Dizajn postova", "Dizajn storija", "Komunikacija sa klijentom", "Pravljenje taskova"],
    Scenario: ["Pisanje scenarija", "Ispravke scenarija", "Istraživanje ideja", "Putovanje"],
    Sastanci: ["Sastanak Daily", "Sastanak mesečni", "Sastanak sa klijentom", "Sastanak sa liderima", "Sastanak 1:1", "Hitan sastanak"],
    Snimatelji: ["Snimanje na terenu", "Putovanje"],
    "Sales tim": ["Prodajni sastanak", "Kvalifikacioni poziv"],
    Editori: ["Edit klipova", "Ispravka klipova", "Istraživanje ideja za edit"],
    "Media Buying": ["Puštanje reklama", "Provera reklama", "Istraživanje novih stvari oko Ads Managera", "Rešavanje problema oko Ads Managera"],
  };
  state.employeeActivities = state.employeeActivities || [];
  Object.entries(catalog).forEach(([category, names]) => names.forEach((name) => {
    if (!state.employeeActivities.some((item) => item.name === name && item.category === category)) state.employeeActivities.push({ id: crypto.randomUUID(), name, category, active: true });
  }));
  state.backup.employeeActivityCatalogV1 = true;
  return true;
}

// Business corrections are explicit migrations, never side effects of opening a page.

let activeFilter = "all";
let activeStatusFilter = "all";
let activeLeadFilter = "all";
let searchTerm = "";
let monthFilter = "";
let dateFromFilter = "";
let dateToFilter = "";
let countryFilter = "all";
const openInvoiceGroups = new Set(["unpaid"]);
const openEmployeeOneOnOneIds = new Set();
let selectedPortalClientId = state.clients[0]?.id || "";
let employeeMonthFilter = currentMonthKey();
let employeeStatusFilter = "all";
let employeeWorkPersonFilter = "all";
let employeeWorkMonthFilter = currentMonthKey();
let employeeWorkClientFilter = "all";
const requestedEmployeeId = new URLSearchParams(location.search).get("employee");
let selectedEmployeeId = state.employees?.some((employee) => employee.id === requestedEmployeeId)
  ? requestedEmployeeId
  : state.employees?.[0]?.id || "";
let employeeProfileTab = "summary";
let employeeOverviewFilter = "all";

const currency = new Intl.NumberFormat("de-AT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

function currentAdminSession() {
  try { return JSON.parse(localStorage.getItem("marketizoAdminSession") || "null"); } catch { return null; }
}

function isOperationalAdminSession() {
  return currentAdminSession()?.role === "operational-admin";
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

function currentMonthKey() {
  return currentDateKey().slice(0, 7);
}

function currentDateKey() {
  if (typeof adminRenderDay !== "undefined" && adminRenderDay) return adminRenderDay;
  const formatter = typeof adminViennaDateFormatter !== "undefined" ? adminViennaDateFormatter : new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit",
  });
  return formatter.format(new Date());
}

function selectedMonthKey() {
  return monthFilter || document.getElementById("invoiceMonthFilter")?.value || currentMonthKey();
}

function monthLabel(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("sr-Latn-RS", { month: "long", year: "numeric" });
}

function loginSlug(value) {
  return String(value || "klijent")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "dj")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "") || "klijent";
}

function withLoginDefaults(client) {
  client.loginEmail = client.loginEmail || `${loginSlug(client.name)}@marketizo.local`;
  client.loginPassword = client.loginPassword || "";
  return client;
}

function withInvoiceDefaults(client) {
  client.invoices = client.invoices || {};
  client.invoiceStartMonth = String(client.invoiceStartMonth || client.startDate || "").slice(0, 7);
  return client;
}

function invoiceStartMonthFor(client) {
  return String(client?.invoiceStartMonth || client?.startDate || "").slice(0, 7);
}

function invoiceHasFinancialHistory(invoice) {
  if (!invoice) return false;
  return Boolean(invoice.originalInvoice || invoice.billingInvoiceId)
    || invoice.invoiceStatus === "Poslat"
    || invoice.paymentStatus === "Plaćeno"
    || invoice.paymentStatus === "Delimično"
    || Number(invoice.paidAmount || 0) > 0
    || invoicePaymentEntries(invoice).length > 0;
}

function reconcileClientInvoiceStart(client, requestedMonth, { ensureStartInvoice = true } = {}) {
  const monthKey = String(requestedMonth || client.startDate || "").slice(0, 7);
  client.invoiceStartMonth = monthKey;
  client.invoices = client.invoices || {};
  if (!monthKey) return false;
  let changed = false;
  Object.keys(client.invoices).forEach((invoiceMonth) => {
    if (invoiceMonth >= monthKey || invoiceHasFinancialHistory(client.invoices[invoiceMonth])) return;
    delete client.invoices[invoiceMonth];
    changed = true;
  });
  if (ensureStartInvoice && !client.invoices[monthKey] && client.status === "Aktivan" && Number(client.revenue || 0) > 0) {
    client.invoices[monthKey] = {
      invoiceStatus: "Nije poslat",
      paymentStatus: "Nije plaćeno",
      paymentMethod: client.paymentMethod || "Firma",
      sentAt: "",
      paidAt: "",
      amount: Number(client.revenue || 0),
    };
    changed = true;
  }
  return changed;
}

function monthlyInvoice(client, monthKey = selectedMonthKey()) {
  client.invoices = client.invoices || {};
  return client.invoices[monthKey] || {
    invoiceStatus: "Nije poslat",
    paymentStatus: "Nije plaćeno",
    paymentMethod: client.paymentMethod || "Firma",
    sentAt: "",
    paidAt: "",
  };
}

function ensureInvoiceMonthRoster(monthKey) {
  if (!monthKey || monthKey <= "2026-09") return false;
  let changed = false;
  (state.clients || []).forEach((client) => {
    const excludedMonths = Array.isArray(client.invoiceExcludedMonths) ? client.invoiceExcludedMonths : [];
    const invoiceStartMonth = invoiceStartMonthFor(client);
    const startsAfterMonth = invoiceStartMonth && invoiceStartMonth > monthKey;
    if (client.billingFrequency === "once" && monthKey !== invoiceStartMonth) return;
    if (client.status !== "Aktivan" || Number(client.revenue || 0) <= 0 || startsAfterMonth || excludedMonths.includes(monthKey)) return;
    client.invoices = client.invoices || {};
    if (client.invoices[monthKey]) return;
    client.invoices[monthKey] = {
      invoiceStatus: "Nije poslat",
      paymentStatus: "Nije plaćeno",
      paymentMethod: client.paymentMethod || "Firma",
      sentAt: "",
      paidAt: "",
      amount: Number(client.revenue || 0),
    };
    changed = true;
  });
  return changed;
}

function invoicePaymentEntries(invoice) {
  return Array.isArray(invoice.payments) ? invoice.payments : [];
}

function invoicePaidAmount(client, monthKey = selectedMonthKey()) {
  const invoice = monthlyInvoice(client, monthKey);
  const payments = invoicePaymentEntries(invoice);
  if (payments.length) return payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  if (Number(invoice.paidAmount || 0) > 0) return Number(invoice.paidAmount);
  return invoice.paymentStatus === "Plaćeno" ? invoiceAmount(client, monthKey) : 0;
}

function invoiceRemainingAmount(client, monthKey = selectedMonthKey()) {
  return Math.max(0, invoiceAmount(client, monthKey) - invoicePaidAmount(client, monthKey));
}

function escapeInvoiceText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function clientCostEmployeeChoicesHtml(options) {
  return [...options].map(item => `<label data-employee-name="${escapeInvoiceText(item.textContent.toLowerCase())}"><input type="checkbox" value="${escapeInvoiceText(item.value)}" /><span>${escapeInvoiceText(item.textContent)}</span></label>`).join("");
}

function clientsForInvoiceMonth(clients, monthKey) {
  return clients.filter((client) => Boolean(client.invoices && client.invoices[monthKey]) && (client.billingFrequency !== "once" || monthKey === invoiceStartMonthFor(client) || invoiceHasFinancialHistory(client.invoices[monthKey])));
}

function financeClientsForMonth(clients, monthKey) {
  return clientsForInvoiceMonth(clients, monthKey).filter((client) => client.status !== "Arhiviran" || invoiceHasFinancialHistory(client.invoices[monthKey]));
}

function invoiceAmount(client, monthKey = selectedMonthKey()) {
  const invoice = monthlyInvoice(client, monthKey);
  const clientRevenue = Number(client.revenue || 0);
  const storedAmount = Number(invoice.amount);
  if (invoice.amount !== undefined && invoice.amount !== null && invoice.amount !== "" && Number.isFinite(storedAmount) && storedAmount >= 0) return storedAmount;
  if (clientRevenue > 0) return clientRevenue;
  return Number(packageConfig[normalizePackage(client.package)]?.price || 0);
}

function groupInvoiceSum(clients, field, monthKey) {
  return clientsForInvoiceMonth(clients, monthKey).reduce((totals, client) => {
    const key = field === "country" ? dashboardCountryLabel(client.country) : client[field] || "Ostalo";
    totals[key] = (totals[key] || 0) + invoiceAmount(client, monthKey);
    return totals;
  }, {});
}

function loadState(sourceData = null) {
  const saved = sourceData ? "" : localStorage.getItem((window.MarketizoRemote?.storageKey?.() || "marketizoAdminData"));
  if (sourceData) return migrateState(structuredClone(sourceData));
  if (!saved) return migrateState(window.location.protocol === "file:" ? structuredClone(starterData) : {});
  try {
    return migrateState(JSON.parse(saved));
  } catch {
    return migrateState(window.location.protocol === "file:" ? structuredClone(starterData) : {});
  }
}

function migrateState(data) {
  const clients = (data.clients || [])
    .map((client) => {
      const normalizedClient = {
        package: "Starter",
        contactName: "",
        contactPhone: "",
            billingDay: 1,
        paymentStatus: "Nije plaćeno",
        invoiceStatus: "Nije poslat",
        paymentMethod: "Firma",
        contractMonths: 3,
        startDate: "",
        metaPageId: "",
        metaFormId: "",
        contractFileName: "",
        contractFileData: "",
        contractNote: "",
        loginEmail: "",
        loginPassword: "",
        invoices: {},
        websiteService: "Ne",
        websitePrice: 0,
        hostingProvider: "",
        hostingExpiresAt: "",
        hostingPrice: 0,
        domainName: "",
        domainExpiresAt: "",
        domainPrice: 0,
        ...client,
        ...packageValues(client.package, client.revenue, client.contractMonths),
        status: normalizeClientStatus(client.status),
      };
      return withInvoiceDefaults(withLoginDefaults(normalizedClient));
    });
  const employees = (data.employees || []).map((employee) => ({
    id: employee.id || crypto.randomUUID(),
    name: "",
    email: "",
    password: "",
    position: "",
    startDate: "",
    salary: 0,
    weeklyHours: 38.5,
    openingHourBalance: 0,
    openingBalanceMonth: "",
    vacationDays: 25,
    openingVacationUsed: 0,
    giftDays: 1,
    isLeader: false,
    leaderId: "",
    status: "Aktivan",
    ...employee,
    weeklyHours: parseNumber(employee.weeklyHours ?? 38.5, 38.5),
    openingHourBalance: parseNumber(employee.openingHourBalance || 0, 0),
    openingBalanceMonth: employee.openingBalanceMonth || shiftMonth(currentMonthKey(), -1),
    vacationDays: parseNumber(employee.vacationDays ?? 25, 25),
    openingVacationUsed: parseNumber(employee.openingVacationUsed || 0, 0),
    giftDays: parseNumber(employee.giftDays ?? 1, 1),
    status: ["Aktivan", "Pauza", "Neaktivan"].includes(employee.status) ? employee.status : "Aktivan",
  }));
  const employeeAbsences = (data.employeeAbsences || []).map((absence) => ({
    id: absence.id || crypto.randomUUID(),
    employeeId: absence.employeeId || employees[0]?.id || "",
    type: absence.type || "Godišnji odmor",
    startDate: absence.startDate || currentDateKey(),
    endDate: absence.endDate || absence.startDate || currentDateKey(),
    note: absence.note || "",
    status: absence.status || "Odobreno",
    requestedAt: absence.requestedAt || "",
    approvedAt: absence.approvedAt || "",
    approvedBy: absence.approvedBy || "",
    rejectedAt: absence.rejectedAt || "",
    rejectedBy: absence.rejectedBy || "",
    rejectionReason: absence.rejectionReason || "",
    ...(absence.cancelledAt ? { cancelledAt: absence.cancelledAt } : {}),
    ...(absence.cancelledBy ? { cancelledBy: absence.cancelledBy } : {}),
    hidden: Boolean(absence.hidden),
  }));
  const employeeWorkLogs = (data.employeeWorkLogs || []).map((log) => ({
    ...(log.production ? { production: log.production } : {}),
    id: log.id || crypto.randomUUID(),
    employeeId: log.employeeId || employees[0]?.id || "",
    date: log.date || currentDateKey(),
    hours: Number(log.hours || 0),
    minutes: window.MarketizoCosts.minutes(log),
    activityId: log.activityId || "",
    activityName: log.activityName || log.note || "Rad",
    activityCategory: log.activityCategory || "Ostalo",
    clientId: log.clientId || "",
    clientName: log.clientName || "",
    type: log.type || "Rad",
    note: log.note || "",
    positive: log.positive || "",
    negative: log.negative || "",
    locked: log.locked !== false,
    submittedAt: log.submittedAt || new Date().toISOString(),
  }));
  const employeeActivities = (data.employeeActivities || []).map((activity) => ({
    id: activity.id || crypto.randomUUID(),
    name: activity.name || "Aktivnost",
    category: activity.category || "Ostalo",
    active: activity.active !== false,
  }));
  const employeeHourAdjustments = (data.employeeHourAdjustments || []).map((adjustment) => ({
    ...adjustment,
    id: adjustment.id || crypto.randomUUID(),
    employeeId: adjustment.employeeId || "",
    date: adjustment.date || currentDateKey(),
    minutes: Math.max(1, Math.round(Number(adjustment.minutes || 0))),
    reason: adjustment.reason || "Korekcija salda",
    createdAt: adjustment.createdAt || new Date().toISOString(),
  }));
  employeeWorkLogs.forEach((log) => {
    const activity = employeeActivities.find((item) => item.id === log.activityId)
      || employeeActivities.find((item) => item.name === log.activityName);
    if ((!log.activityCategory || log.activityCategory === "Ostalo") && activity?.category) {
      log.activityCategory = activity.category;
    }
  });
  const employeeDocuments = (data.employeeDocuments || []).map((documentItem) => ({
    id: documentItem.id || crypto.randomUUID(),
    employeeId: documentItem.employeeId || employees[0]?.id || "",
    month: documentItem.month || currentMonthKey(),
    type: documentItem.type || "Faktura",
    fileName: documentItem.fileName || "",
    fileData: documentItem.fileData || "",
    note: documentItem.note || "",
    uploadedBy: documentItem.uploadedBy || "Admin",
    uploadedAt: documentItem.uploadedAt || new Date().toISOString(),
  }));
  const employeeLateRecords = (data.employeeLateRecords || []).map((record) => ({
    id: record.id || crypto.randomUUID(),
    employeeId: record.employeeId || employees[0]?.id || "",
    date: record.date || currentDateKey(),
    minutes: Number(record.minutes || 0),
    penaltyMinutes: Math.max(15, Number(record.penaltyMinutes || record.minutes || 0)),
    reason: record.reason || "",
    acknowledgedAt: record.acknowledgedAt || "",
    createdAt: record.createdAt || new Date().toISOString(),
  }));
  const employeeGoals = (data.employeeGoals || []).map((goal) => ({
    id: goal.id || crypto.randomUUID(),
    employeeId: goal.employeeId || employees[0]?.id || "",
    title: goal.title || "",
    target: goal.target || "",
    startDate: goal.startDate || currentDateKey(),
    endDate: goal.endDate || currentDateKey(),
    progress: Number(goal.progress || 0),
    status: goal.status || "U toku",
    note: goal.note || "",
    category: goal.category || "Razvoj",
    completedDate: goal.completedDate || (goal.status === "Završeno" ? currentDateKey() : ""),
  }));
  const employeeRatings = (data.employeeRatings || []).map((rating) => ({
    id: rating.id || crypto.randomUUID(),
    employeeId: rating.employeeId || employees[0]?.id || "",
    month: rating.month || currentMonthKey(),
    source: rating.source || "Vlasnik",
    reviewer: rating.reviewer || "",
    score: Math.min(5, Math.max(1, Number(rating.score || 1))),
    note: rating.note || "",
    createdAt: rating.createdAt || new Date().toISOString(),
  }));
  const employeeRecognitions = (data.employeeRecognitions || []).map((item) => ({
    id: item.id || crypto.randomUUID(),
    employeeId: item.employeeId || employees[0]?.id || "",
    month: item.month || currentMonthKey(),
    type: item.type || "Pohvala",
    author: item.author || "Admin",
    text: item.text || "",
    createdAt: item.createdAt || new Date().toISOString(),
  }));
  const employeeOneOnOnes = (data.employeeOneOnOnes || []).map((note) => ({
    id: note.id || crypto.randomUUID(),
    employeeId: note.employeeId || employees[0]?.id || "",
    date: note.date || currentDateKey(),
    title: note.title || "1:1 sastanak",
    note: note.note || "",
    createdBy: note.createdBy || "Admin",
    visibleToEmployee: note.visibleToEmployee !== false,
  }));
  const employeeReports = (data.employeeReports || []).map((report) => ({
    ...report,
    id: report.id || crypto.randomUUID(),
    employeeId: report.employeeId || employees[0]?.id || "",
    recipientId: report.recipientId || "",
    date: report.date || currentDateKey(),
    title: report.title || "Dnevni izveštaj",
    positive: report.positive || "",
    negative: report.negative || "",
    note: report.note || "",
    createdAt: report.createdAt || new Date().toISOString(),
  }));
  const companyPlans = (data.companyPlans || []).map((plan) => ({
    id: plan.id || crypto.randomUUID(),
    date: plan.date || currentDateKey(),
    title: plan.title || "",
    note: plan.note || "",
    type: plan.type || "Plan firme",
    createdAt: plan.createdAt || new Date().toISOString(),
  }));
  const notifications = (data.notifications || []).map((notification) => ({
    id: notification.id || crypto.randomUUID(),
    key: notification.key || "",
    scope: notification.scope || "admin",
    targetId: notification.targetId || "",
    type: notification.type || "info",
    title: notification.title || "Obaveštenje",
    message: notification.message || "",
    read: Boolean(notification.read),
    hiddenUntil: notification.hiddenUntil || "",
    createdAt: notification.createdAt || new Date().toISOString(),
  }));
  return {
    ...structuredClone(starterData),
    ...data,
    clients,
    deals: data.deals || [],
    tasks: data.tasks || [],
    leads: (data.leads || []).map((lead) => {
      const status = normalizeLeadStatus(lead.status);
      const reactedAt = lead.calledAt || lead.lastContact || lead.lastStatusChangeAt || "";
      return {
        email: "",
        location: "",
        estimate: 0,
        responsible: "",
        nextAction: "",
        lossReason: "",
        customFields: {},
        lastContact: isClientLeadStatusContacted(status) ? reactedAt : "",
        lastStatusChangeAt: lead.lastStatusChangeAt || (isClientLeadStatusContacted(status) ? reactedAt : ""),
        ...lead,
        status,
        calledAt: isClientLeadStatusContacted(status) ? reactedAt || lead.calledAt || "" : null,
      };
    }),
    teamMembers: data.teamMembers || [],
    employees,
    employeeAbsences,
    employeeWorkLogs,
    employeeActivities,
    employeeHourAdjustments,
    employeeDocuments,
    employeeLateRecords,
    employeeGoals,
    employeeRatings,
    employeeRecognitions,
    employeeOneOnOnes,
    employeeReports,
    companyPlans,
    notifications,
    backup: {
      recommendedLocation: "Google Drive / Marketizo Backups",
      ...(data.backup || {} || {}),
    },
  };
}

function packageValues(packageName, revenue, contractMonths) {
  const normalized = normalizePackage(packageName);
  if (normalized === "Internal") {
    return { package: normalized, revenue: 0, contractMonths: 0 };
  }
  const config = packageConfig[normalized] || packageConfig.Starter;
  const isStandard = normalized === "Starter" || normalized === "Business" || normalized === "Enterprise";
  return {
    package: normalized,
    revenue: isStandard ? config.price : Number(revenue || config.price),
    contractMonths: Number(contractMonths || config.months),
  };
}

function normalizePackage(packageName) {
  if (packageName === "Garancija paket" || packageName === "Lead Guarantee") return "Starter";
  if (packageName === "Content + Ads") return "Business";
  if (packageName === "Full Growth") return "Enterprise";
  if (packageName === "Internal Growth") return "Internal";
  return packageName || "Starter";
}

function normalizeClientStatus(status) {
  if (status === "Interni") return "Interni";
  if (status === "Pauza") return "Pauza";
  if (status === "Neaktivan") return "Neaktivan";
  if (status === "Arhiviran") return "Arhiviran";
  return "Aktivan";
}

function normalizeLeadStatus(status) {
  const mapped = legacyLeadStatusMap[status] || status || "Novi";
  return clientLeadStatuses.includes(mapped) ? mapped : "Novi";
}

function isWonClientLeadStatus(status) {
  return normalizeLeadStatus(status) === "Dobijen";
}

function isLostClientLeadStatus(status) {
  return normalizeLeadStatus(status) === "Izgubljen";
}

function isOpenClientLeadStatus(status) {
  const normalized = normalizeLeadStatus(status);
  return normalized !== "Dobijen" && normalized !== "Izgubljen";
}

function isClientLeadStatusContacted(status) {
  return normalizeLeadStatus(status) !== "Novi";
}

function confirmedFormRecordId(form) {
  form.dataset ||= {};
  const fingerprint = JSON.stringify(Array.from(new FormData(form).entries()));
  if (form.dataset.retryFingerprint !== fingerprint) {
    form.dataset.retryFingerprint = fingerprint;
    form.dataset.retryId = crypto.randomUUID();
  }
  return form.dataset.retryId;
}
function clearConfirmedFormRecordId(form) {
  delete form.dataset.retryId;
  delete form.dataset.retryFingerprint;
}
function addConfirmedRecord(collection, record) {
  const existing = collection.find(item => item.id === record.id);
  if (!existing) collection.unshift(record);
  return existing || record;
}

let invoiceStatusChanges = new Map();
let invoiceStatusSaveTimer = null;
let invoiceStatusSaving = false;
let invoiceStatusSaveFailed = false;
let invoiceStatusChangeRevision = 0;

function invoiceStatusChangeKey(clientId, month, field) {
  return JSON.stringify([clientId, month, field]);
}

function updateInvoiceStatusSaveNotice() {
  let notice = document.getElementById("invoiceStatusSaveNotice");
  if (!notice && !invoiceStatusChanges.size) return;
  if (!notice) {
    notice = document.createElement("aside");
    notice.id = "invoiceStatusSaveNotice";
    notice.className = "invoice-save-notice";
    notice.setAttribute("role", "status");
    const text = document.createElement("span");
    const retry = document.createElement("button");
    retry.type = "button"; retry.className = "secondary-button"; retry.textContent = "Pokušaj ponovo";
    retry.addEventListener("click", () => { invoiceStatusSaveFailed = false; scheduleInvoiceStatusSave(); });
    notice.append(text, retry); document.querySelector("main")?.prepend(notice);
  }
  notice.hidden = !invoiceStatusChanges.size;
  notice.querySelector("span").textContent = invoiceStatusSaveFailed
    ? `Izmene računa nisu sačuvane (${invoiceStatusChanges.size}). Izbori su zadržani. Pokušaj ponovo.`
    : `Čuvamo izmene računa (${invoiceStatusChanges.size}). Možeš menjati i druge statuse; sačekaj potvrdu pre zatvaranja stranice.`;
  notice.querySelector("button").hidden = !invoiceStatusSaveFailed;
  document.querySelectorAll("select[data-invoice-field]").forEach(control => {
    const pending = invoiceStatusChanges.get(invoiceStatusChangeKey(control.dataset.invoiceClient, control.dataset.invoiceMonth, control.dataset.invoiceField));
    control.dataset.invoicePending = pending ? "true" : "false";
    if (pending) control.value = pending.value;
  });
}

function scheduleInvoiceStatusSave() {
  if (!invoiceStatusChanges.size || invoiceStatusSaveFailed) return;
  clearTimeout(invoiceStatusSaveTimer);
  invoiceStatusSaveTimer = setTimeout(flushInvoiceStatusChanges, 100);
}

function queueInvoiceStatusChange(control) {
  const field = control.dataset.invoiceField;
  const allowed = { invoiceStatus: ["Nije poslat", "Poslat"], paymentStatus: ["Nije plaćeno", "Delimično", "Plaćeno", "Kasni"], paymentMethod: ["Firma", "Keš"] };
  if (!allowed[field]?.includes(control.value)) return;
  const month = control.dataset.invoiceMonth || selectedMonthKey();
  const change = { clientId: control.dataset.invoiceClient, month, field, value: control.value, at: new Date().toISOString(), revision: ++invoiceStatusChangeRevision };
  invoiceStatusChanges.set(invoiceStatusChangeKey(change.clientId, month, field), change);
  updateInvoiceStatusSaveNotice(); scheduleInvoiceStatusSave();
}

function renderInvoiceStatusChangesWhenIdle() {
  const focused = document.activeElement;
  if (focused?.matches?.("select[data-invoice-field]")) {
    focused.addEventListener("blur", () => setTimeout(renderInvoiceStatusChangesWhenIdle, 0), { once: true });
    return;
  }
  if (!invoiceStatusSaving) renderAll();
}

async function flushInvoiceStatusChanges() {
  if (invoiceStatusSaving || invoiceStatusSaveFailed || !invoiceStatusChanges.size || adminConfirmedSaveInFlight) return;
  invoiceStatusSaving = true;
  const batch = [...invoiceStatusChanges.entries()];
  const previous = structuredClone(state);
  let saved = false;
  try {
    for (const [, change] of batch) {
      const client = state.clients.find(item => item.id === change.clientId);
      const invoice = client?.invoices?.[change.month];
      if (!invoice) throw new Error("Račun više nije u izabranom mesecu. Proveri račun pre ponavljanja izmene.");
      invoice[change.field] = change.value;
      if (change.field === "invoiceStatus") {
        client.invoiceStatus = change.value;
        invoice.sentAt = change.value === "Poslat" ? invoice.sentAt || change.at : "";
      }
      if (change.field === "paymentStatus") {
        client.paymentStatus = change.value;
        if (change.value === "Plaćeno") invoice.paidAt = change.at;
      }
      if (change.field === "paymentMethod") client.paymentMethod = change.value;
    }
    saved = await confirmAdminSave(previous, { immediate: true });
    if (saved) {
      for (const [key, change] of batch) if (invoiceStatusChanges.get(key)?.revision === change.revision) invoiceStatusChanges.delete(key);
    } else invoiceStatusSaveFailed = true;
  } catch (error) {
    state = previous; window.MarketizoRemote?.cache?.(state);
    invoiceStatusSaveFailed = true;
    showToast("Nije sačuvano", error.message || "Izbori su zadržani. Pokušaj ponovo.", "warn");
  } finally {
    invoiceStatusSaving = false;
    if (!invoiceStatusChanges.size || invoiceStatusSaveFailed) renderInvoiceStatusChangesWhenIdle();
    updateInvoiceStatusSaveNotice();
    if (saved && !invoiceStatusChanges.size) showToast("Sačuvano", "Sve izmene statusa računa su potvrđene.", "ok");
    else scheduleInvoiceStatusSave();
  }
}

window.addEventListener("beforeunload", event => {
  if (!invoiceStatusChanges.size) return;
  event.preventDefault(); event.returnValue = "";
});

let adminConfirmedSaveInFlight = false;
async function confirmAdminSave(previous, options = {}) {
  adminConfirmedSaveInFlight = true;
  try {
    const saved = await saveState(options);
    if (!saved?.ok) {
      state = previous;
      window.MarketizoRemote?.cache?.(state);
      showToast("Nije sačuvano", saved?.error || "Pokušaj ponovo; forma je zadržana.", "warn");
      return false;
    }
    if (saved.payload) {
      state = loadState(saved.payload);
      window.MarketizoRemote?.adoptBaseline?.(state);
    }
    return true;
  } finally { adminConfirmedSaveInFlight = false; if (typeof scheduleInvoiceStatusSave === "function") scheduleInvoiceStatusSave(); }
}

function saveState(options = {}) {
  if (options.remote !== false && !onlineHydrationComplete) return Promise.resolve({ ok: false, error: "Sačekaj da se online podaci učitaju pa pokušaj ponovo." });
  window.MarketizoRemote?.cache?.(state);
  if (options.remote !== false && onlineHydrationComplete && window.MarketizoRemote) {
    return window.MarketizoRemote.save(state, { immediate: options.immediate === true });
  }
  return Promise.resolve({ ok: true, localOnly: true });
}

window.addEventListener("marketizo-state-conflict", (event) => {
  if (event.detail?.payload) {
    state = loadState(event.detail.payload);
    renderAll();
  }
  showToast("Podaci su osveženi", event.detail?.message || "Neko je već uneo novije podatke. Ponovi poslednju izmenu.", "warn");
});

function setAdminLoadStatus(ready, message = "Učitavanje online podataka…") {
  document.body.classList.toggle("crm-online-loading", !ready);
  document.getElementById("admin")?.setAttribute("aria-busy", String(!ready));
  let notice = document.getElementById("crmOnlineLoadNotice");
  if (!notice) {
    notice = document.createElement("aside");
    notice.id = "crmOnlineLoadNotice";
    notice.setAttribute("role", "status");
    const text = document.createElement("span");
    text.dataset.loadMessage = "true";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Pokušaj ponovo";
    retry.addEventListener("click", () => window.location.reload());
    notice.append(text, retry);
    document.querySelector("main")?.prepend(notice);
  }
  notice.hidden = ready;
  notice.querySelector("[data-load-message]").textContent = message;
  notice.querySelector("button").hidden = ready || message === "Učitavanje online podataka…";
}

async function hydrateOnlineState() {
  if (!window.MarketizoRemote || window.location.protocol === "file:") {
    onlineHydrationComplete = true;
    setAdminLoadStatus(true);
    return;
  }
  setAdminLoadStatus(false);
  let result;
  try {
    // Normalize and adopt the baseline before caching; avoid serializing the
    // entire database twice on the critical path to the first dashboard paint.
    result = await window.MarketizoRemote.load({ writeLocal: false });
  } catch (error) {
    console.error("Online state load failed", error);
    showToast("Online baza nije dostupna", "Podaci nisu poslati da se postojeća baza ne bi prepisala.", "warn");
    setAdminLoadStatus(false, "Online podaci nisu dostupni. Proveri vezu i pokušaj ponovo.");
    return;
  }
  if (result.payload) {
    state = loadState(result.payload);
    window.MarketizoRemote.adoptBaseline?.(state);
    onlineHydrationComplete = true;
    setAdminLoadStatus(true);
    renderAll({ cacheNotifications: false });
    const cacheLoadedState = () => window.setTimeout(() => window.MarketizoRemote?.cache?.(state), 0);
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(cacheLoadedState);
    else cacheLoadedState();
    showToast("Online baza", "Podaci su učitani iz zajedničke baze.", "ok");
    window.dispatchEvent(new Event("marketizo-cost-data-ready"));
    return;
  }
  if (result.configured && result.empty) {
    setAdminLoadStatus(false, "Zajednička baza nema podatke. Automatska inicijalizacija je zaustavljena.");
    return;
  }
  setAdminLoadStatus(false, result.error || "Online podaci nisu učitani. Proveri prijavu i pokušaj ponovo.");
}

function parseNumber(value, fallback = 0) {
  const normalized = String(value ?? "").replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? number : fallback;
}

function formatHours(value) {
  const number = Math.round(parseNumber(value) * 100) / 100;
  return Number.isInteger(number) ? String(number) : String(number).replace(".", ",");
}

function formatNumber(value) {
  return formatHours(value);
}

function showToast(title, message = "", type = "ok") {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const signature = `${title}|${message}`;
  if ([...stack.children].some((item) => item.dataset.signature === signature)) return;
  while (stack.children.length >= 3) stack.firstElementChild?.remove();
  const toast = document.createElement("div");
  toast.className = `toast-message ${notificationClass(type)}`;
  toast.dataset.signature = signature;
  toast.innerHTML = `<strong>${escapeInvoiceText(title)}</strong>${message ? `<span>${escapeInvoiceText(message)}</span>` : ""}`;
  stack.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 4200);
}

function setupPasswordToggles() {
  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    if (button.dataset.ready === "true") return;
    button.dataset.ready = "true";
    button.addEventListener("click", () => {
      const field = button.closest(".password-field");
      const input = field?.querySelector("input");
      if (!input) return;
      const visible = input.type === "text";
      input.type = visible ? "password" : "text";
      button.textContent = visible ? "Prikaži" : "Sakrij";
      button.setAttribute("aria-label", visible ? "Prikaži lozinku" : "Sakrij lozinku");
    });
  });
}

function bySearch(item) {
  const haystack = Object.values(item).join(" ").toLowerCase();
  return haystack.includes(searchTerm.toLowerCase());
}

function visibleClients() {
  return state.clients.filter((client) => bySearch(client) && byCountry(client) && byDateRange(client) && byMonth(client));
}

function byCountry(client) {
  if (countryFilter === "all") return true;
  const aliases = {
    at: "austrija",
    de: "nemačka",
    rs: "srbija",
    hr: "hrvatska",
    austria: "austrija",
    österreich: "austrija",
    austrija: "austrija",
    germany: "nemačka",
    deutschland: "nemačka",
    nemačka: "nemačka",
    srbija: "srbija",
    serbia: "srbija",
    hrvatska: "hrvatska",
    croatia: "hrvatska",
  };
  const normalize = (value) => aliases[String(value || "").trim().toLowerCase()] || String(value || "").trim().toLowerCase();
  return normalize(client.country) === normalize(countryFilter);
}

function byDateRange(client) {
  if (!dateFromFilter && !dateToFilter) return true;
  if (!client.startDate) return false;
  return (!dateFromFilter || client.startDate >= dateFromFilter)
    && (!dateToFilter || client.startDate <= dateToFilter);
}

function byMonth(client) {
  if (!monthFilter) return true;
  if (client.invoices?.[monthFilter]) return true;
  if (!client.startDate) return true;
  const [year, month] = monthFilter.split("-").map(Number);
  const periodEnd = new Date(year, month, 0, 23, 59, 59);
  return new Date(client.startDate) <= periodEnd;
}

function statusClass(client) {
  if (client.status === "Interni") return "ok";
  if (client.status === "Neaktivan" || client.status === "Arhiviran") return "danger";
  if (client.status === "Pauza") return "warn";
  return "ok";
}

function leadDueAt(lead) {
  return new Date(new Date(lead.createdAt).getTime() + leadSlaHours * 60 * 60 * 1000);
}

function leadHoursLeft(lead) {
  return (leadDueAt(lead).getTime() - Date.now()) / 36e5;
}

function leadSlaClass(lead) {
  if (lead.status !== "Novi") return "ok";
  const hoursLeft = leadHoursLeft(lead);
  if (hoursLeft <= 0) return "danger";
  if (hoursLeft <= 4) return "warn";
  return "ok";
}

function leadSlaLabel(lead) {
  if (lead.status !== "Novi") return "Kontaktiran";
  const hoursLeft = leadHoursLeft(lead);
  if (hoursLeft <= 0) return "Istekao rok";
  if (hoursLeft < 1) return "Manje od 1h";
  return `${Math.ceil(hoursLeft)}h do isteka`;
}

function isLeadVisibleByFilter(lead) {
  if (activeLeadFilter === "all") return true;
  if (activeLeadFilter === "Istekao rok") return lead.status === "Novi" && leadHoursLeft(lead) <= 0;
  return lead.status === activeLeadFilter;
}

function normalizePhone(phone) {
  return String(phone).replace(/[^\d+]/g, "");
}

function isClientLeadContacted(lead) {
  return Boolean(lead.calledAt) || isClientLeadStatusContacted(lead.status);
}

function clientLeads(client) {
  return (state.leads || []).filter((lead) => lead.clientId ? lead.clientId === client.id : lead.client === client.name);
}

function clientLeadStats(client) {
  const leads = clientLeads(client);
  const contacted = leads.filter(isClientLeadContacted).length;
  const open = leads.filter((lead) => normalizeLeadStatus(lead.status) === "Novi").length;
  const late = leads.filter((lead) => normalizeLeadStatus(lead.status) === "Novi" && lead.createdAt && hoursSince(lead.createdAt) >= clientLeadSlaHours).length;
  return { total: leads.length, contacted, open, late };
}

function renderAdminPanel() {
  const scopedClients = dashboardFinanceClients();
  const monthKey = monthFilter || currentMonthKey();
  const active = financeClientsForMonth(scopedClients, monthKey);
  const mrr = active.reduce((sum, client) => sum + invoiceAmount(client, monthKey), 0);
  const totals = dashboardInvoiceTotals(active, monthKey);
  const paidClients = active.filter((client) => invoiceRemainingAmount(client, monthKey) < 0.005);
  const unpaidClients = active.filter((client) => invoiceRemainingAmount(client, monthKey) >= 0.005);
  const paidTotal = totals.paid;
  const unpaidTotal = totals.remaining;
  const unsentClients = active.filter((client) => monthlyInvoice(client, monthKey).invoiceStatus !== "Poslat");

  setText("adminTotalClients", financeClientsForMonth(dashboardClients(), monthKey).filter(client => client.status !== "Arhiviran").length);
  setText("adminMrr", currency.format(mrr));
  setText("adminPaidTotal", currency.format(paidTotal));
  setText("adminPaidCount", `${paidClients.length} bez ostatka za naplatu`);
  setText("adminUnpaidTotal", currency.format(unpaidTotal));
  setText("adminUnpaidCount", `${unpaidClients.length} sa ostatkom · ${unsentClients.length} računa nije poslato`);
  setText("adminCollectionRate", `${totals.rate}%`);
  renderAdminActionSummary(active, monthKey);
  renderDashboardFilterNotice();
  renderRevenueTrend(monthKey);
  renderPaymentDonut(active, monthKey);
  renderClientGrowth(monthKey);
  renderTeamUtilization(monthKey);
  renderInvoiceAging(monthKey);
  renderTopDebtors(monthKey);
  renderRevenueBreakdown(active, monthKey);
  renderAdminNotifications();
  renderAdminClientSnapshot(financeClientsForMonth(dashboardClients(), monthKey).filter(client => client.status !== "Arhiviran"));
  renderAdminEmployeeRisk(monthKey);
  renderContractExpiryList();
  window.MarketizoDashboardHelp?.refresh();
}

function dashboardClients() {
  return state.clients.filter((client) => bySearch(client) && byCountry(client) && byDateRange(client));
}

function dashboardFinanceClients() {
  return [...state.clients, ...(state.billingOneOffClients || [])].filter((client) => bySearch(client) && byCountry(client) && byDateRange(client));
}

function dashboardInvoiceTotals(clients, monthKey) {
  const totals = clients.reduce((result, client) => {
    const amount = Math.max(0, invoiceAmount(client, monthKey));
    const paid = Math.max(0, invoicePaidAmount(client, monthKey));
    result.billed += amount;
    result.paid += paid;
    result.covered += Math.min(amount, paid);
    result.remaining += Math.max(0, amount - paid);
    result.excess += Math.max(0, paid - amount);
    return result;
  }, { billed: 0, paid: 0, covered: 0, remaining: 0, excess: 0 });
  totals.rate = totals.billed ? Math.round(totals.covered / totals.billed * 100) : 0;
  return totals;
}

function dashboardTeamRows(monthKey) {
  const today = currentDateKey();
  return (state.employees || []).filter((employee) => employee.status === "Aktivan" && employee.active !== false).map((employee) => {
    const expected = employeeExpectedHoursToDate(employee, monthKey);
    const logged = (state.employeeWorkLogs || []).filter((log) => log.employeeId === employee.id
      && String(log.date || "").startsWith(monthKey) && log.date < today)
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    return { name: employee.name, expected, logged, ratio: expected ? Math.round(logged / expected * 1000) / 10 : null };
  }).filter((row) => row.expected > 0).sort((a, b) => b.ratio - a.ratio);
}

function dashboardContractRows() {
  const today = currentDateKey();
  return state.clients
    .map((client) => ({ client, endDate: contractEndDate(client) }))
    .filter(({ client, endDate }) => endDate && daysBetween(today, endDate) <= 30 && daysBetween(today, endDate) >= 0 && !(state.dismissedNotificationKeys || []).includes(`contract-expiry-${client.id}-${endDate}`))
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
}

function dashboardOutstandingRows(endMonth) {
  const totals = new Map();
  dashboardMonths(endMonth, 12).forEach((month) => financeClientsForMonth(dashboardFinanceClients(), month).forEach((client) => {
    const remaining = invoiceRemainingAmount(client, month);
    if (!remaining) return;
    const age = invoiceAgeDays(monthlyInvoice(client, month), month);
    const current = totals.get(client.id) || { client, total: 0, overdueTotal: 0, oldestAge: 0 };
    current.total += remaining;
    if (age > 30) current.overdueTotal += remaining;
    current.oldestAge = Math.max(current.oldestAge, age);
    totals.set(client.id, current);
  }));
  return [...totals.values()].sort((a, b) => b.total - a.total);
}

function renderAdminActionSummary(active, monthKey) {
  const target = document.getElementById("adminActionSummary");
  if (!target) return;
  const unsent = active.filter((client) => monthlyInvoice(client, monthKey).invoiceStatus !== "Poslat");
  const overdue = dashboardOutstandingRows(monthKey).filter((row) => row.overdueTotal > 0);
  const overdueTotal = overdue.reduce((sum, row) => sum + row.overdueTotal, 0);
  const teamExceptions = dashboardTeamRows(monthKey).filter((row) => row.ratio < 80 || row.ratio > 110);
  const contracts = dashboardContractRows();
  const cards = [
    { view: "reports", tone: "warn", value: unsent.length, label: "računa nije poslato", detail: monthLabel(monthKey) },
    { view: "reports", tone: "danger", value: currency.format(overdueTotal), label: "duga preko 30 dana", detail: `${overdue.length} klijenata` },
    { view: "employees", tone: "warn", value: teamExceptions.length, label: "zaposlenih odstupa od plana sati", detail: "ispod 80% ili preko 110%" },
    { view: "clients", tone: "info", value: contracts.length, label: "ugovora ističe uskoro", detail: "narednih 30 dana" },
  ];
  target.innerHTML = cards.map((card, index) => `<div class="dashboard-action-wrap"><button class="dashboard-action-card ${card.tone}" type="button" data-go-view="${card.view}"><strong>${dashboardEscape(card.value)}</strong><span>${card.label}</span><small>${dashboardEscape(card.detail)}</small></button><button type="button" class="dashboard-help-trigger action-help" data-dashboard-help="action-${index}" aria-label="Objašnjenje: ${dashboardEscape(card.label)}" aria-expanded="false" aria-controls="dashboardHelpPanel">?</button></div>`).join("");
}

function dashboardEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function dashboardMonths(endMonth, count = 6) {
  return Array.from({ length: count }, (_, index) => shiftMonth(endMonth, index - count + 1));
}

function shortMonthLabel(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("sr-Latn-RS", { month: "short" }).replace(".", "");
}

function renderDashboardFilterNotice() {
  const notice = document.getElementById("adminFilterNotice");
  const text = document.getElementById("adminFilterNoticeText");
  if (!notice || !text) return;
  const filters = [];
  if (searchTerm) filters.push(`Pretraga: “${searchTerm}”`);
  if (monthFilter) filters.push(monthLabel(monthFilter));
  if (dateFromFilter) filters.push(`početak saradnje od ${dateFromFilter}`);
  if (dateToFilter) filters.push(`početak saradnje do ${dateToFilter}`);
  if (countryFilter !== "all") filters.push(countryFilter);
  notice.hidden = filters.length === 0;
  text.textContent = filters.join(" · ");
}

function renderRevenueTrend(endMonth) {
  const target = document.getElementById("adminRevenueTrend");
  if (!target) return;
  const months = dashboardMonths(endMonth);
  const points = months.map((month) => {
    const clients = financeClientsForMonth(dashboardFinanceClients(), month);
    return { month, billed: clients.reduce((sum, client) => sum + invoiceAmount(client, month), 0), paid: clients.reduce((sum, client) => sum + invoicePaidAmount(client, month), 0) };
  });
  const max = Math.max(1, ...points.flatMap((point) => [point.billed, point.paid]));
  const width = 720, height = 210, padX = 38, padY = 22, chartWidth = width - padX * 2, chartHeight = height - padY * 2;
  const xy = (value, index) => [padX + (chartWidth * index) / Math.max(1, points.length - 1), padY + chartHeight - (value / max) * chartHeight];
  const line = (field) => points.map((point, index) => xy(point[field], index).join(",")).join(" ");
  const latest = points.at(-1), previous = points.at(-2);
  const delta = previous?.billed ? Math.round(((latest.billed - previous.billed) / previous.billed) * 100) : latest.billed ? null : 0;
  target.innerHTML = `<div class="chart-legend"><span><i class="legend-dot billed"></i>Fakturisano</span><span><i class="legend-dot paid"></i>Naplaćeno</span></div><div class="line-chart-wrap"><svg class="line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafikon fakturisanog i naplaćenog prihoda">${[0, .25, .5, .75, 1].map((ratio) => `<line x1="${padX}" y1="${padY + chartHeight * ratio}" x2="${width - padX}" y2="${padY + chartHeight * ratio}" class="chart-gridline" />`).join("")}<polyline points="${line("billed")}" class="trend-line billed" /><polyline points="${line("paid")}" class="trend-line paid" />${points.map((point, index) => { const billed = xy(point.billed, index), paid = xy(point.paid, index); return `<circle cx="${billed[0]}" cy="${billed[1]}" r="5" class="trend-dot billed"><title>${dashboardEscape(monthLabel(point.month))}: ${currency.format(point.billed)}</title></circle><circle cx="${paid[0]}" cy="${paid[1]}" r="5" class="trend-dot paid"><title>${dashboardEscape(monthLabel(point.month))}: ${currency.format(point.paid)}</title></circle>`; }).join("")}</svg></div><div class="chart-axis">${points.map((point) => `<span>${dashboardEscape(shortMonthLabel(point.month))}</span>`).join("")}</div><div class="trend-summary"><span><b>${currency.format(latest.billed)}</b> fakturisano</span><span><b>${currency.format(latest.paid)}</b> naplaćeno</span><span class="${delta >= 0 ? "positive" : "negative"}"><b>${delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta}%`}</b> ${delta === null ? "prethodni mesec je bio 0 €" : "prema prethodnom mesecu"}</span></div>`;
}

function renderPaymentDonut(clients, monthKey) {
  const target = document.getElementById("adminPaymentDonut");
  if (!target) return;
  setText("adminPaymentMonth", monthLabel(monthKey));
  const { billed, paid, remaining, excess, rate: ratio } = dashboardInvoiceTotals(clients, monthKey);
  target.innerHTML = `<div class="donut-layout"><div class="donut-chart" style="--paid:${ratio * 3.6}deg"><div><strong>${ratio}%</strong><span>naplaćeno</span></div></div><div class="donut-stats"><p><span><i class="legend-dot paid"></i>Naplaćeno</span><strong>${currency.format(paid)}</strong></p><p><span><i class="legend-dot open"></i>Otvoreno</span><strong>${currency.format(remaining)}</strong></p>${excess > 0.005 ? `<p><span>Uplate iznad vrednosti računa</span><strong>${currency.format(excess)}</strong></p>` : ""}<p><span>Ukupno računa</span><strong>${clients.length}</strong></p></div></div>`;
}

function renderClientGrowth(endMonth) {
  const target = document.getElementById("adminClientGrowth");
  if (!target) return;
  const months = dashboardMonths(endMonth);
  const values = months.map((month) => dashboardClients().filter((client) => client.status !== "Interni" && String(client.startDate || "").slice(0, 7) === month).length);
  const max = Math.max(1, ...values);
  target.innerHTML = `<div class="column-chart">${months.map((month, index) => `<div class="column-item"><strong>${values[index]}</strong><div class="column-track"><span style="height:${Math.max(values[index] ? 10 : 2, (values[index] / max) * 100)}%"></span></div><small>${dashboardEscape(shortMonthLabel(month))}</small></div>`).join("")}</div>`;
}

function renderTeamUtilization(monthKey) {
  const target = document.getElementById("adminTeamUtilization");
  if (!target) return;
  const employees = dashboardTeamRows(monthKey);
  const exceptions = employees.filter((item) => item.ratio < 80 || item.ratio > 110);
  const normal = employees.filter((item) => item.ratio >= 80 && item.ratio <= 110);
  const rows = (items) => items.map((item) => `<div class="modern-bar-row utilization-row ${item.ratio < 80 ? "under" : item.ratio > 110 ? "over" : "normal"}"><div><strong>${dashboardEscape(item.name)}</strong><span>${formatHours(item.logged)} / ${formatHours(item.expected)}h</span></div><div class="modern-bar-track"><span style="width:${Math.min(100, item.ratio)}%"></span></div><small>${item.ratio}%</small></div>`).join("");
  target.innerHTML = employees.length ? `<div class="modern-bars">${rows(exceptions)}${normal.length ? `<details class="utilization-all"><summary>Prikaži uredne (${normal.length})</summary><div class="modern-bars">${rows(normal)}</div></details>` : ""}</div>` : '<p class="chart-empty">Nema završenih radnih dana sa planiranim satima za prikaz.</p>';
}

function invoiceAgeDays(invoice, monthKey) {
  const date = new Date(invoice.sentAt || `${monthKey}-01T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return 0;
  const sentDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  // Calendar days in the business timezone, including across DST changes.
  return Math.max(0, Math.round((Date.parse(`${currentDateKey()}T00:00:00Z`) - Date.parse(`${sentDay}T00:00:00Z`)) / 86400000));
}

function renderInvoiceAging(endMonth) {
  const target = document.getElementById("adminInvoiceAging");
  if (!target) return;
  const buckets = [{ label: "0–7 dana", min: 0, max: 7, value: 0 }, { label: "8–14 dana", min: 8, max: 14, value: 0 }, { label: "15–30 dana", min: 15, max: 30, value: 0 }, { label: "Preko 30 dana", min: 31, max: Infinity, value: 0 }];
  dashboardMonths(endMonth, 12).forEach((month) => financeClientsForMonth(dashboardFinanceClients(), month).forEach((client) => {
    const remaining = invoiceRemainingAmount(client, month);
    if (!remaining) return;
    const age = invoiceAgeDays(monthlyInvoice(client, month), month);
    const bucket = buckets.find((item) => age >= item.min && age <= item.max);
    if (bucket) bucket.value += remaining;
  }));
  renderModernBars(target, buckets.map((bucket) => [bucket.label, bucket.value]), (value) => currency.format(value));
}

function renderTopDebtors(endMonth) {
  const target = document.getElementById("adminTopDebtors");
  if (!target) return;
  const rows = dashboardOutstandingRows(endMonth).slice(0, 5);
  target.innerHTML = rows.length ? `<div class="debtor-list">${rows.map((row, index) => `<button type="button" data-go-view="reports"><b>${index + 1}</b><span><strong>${dashboardEscape(row.client.name)}</strong><small>najstarije ${row.oldestAge} dana</small></span><em>${currency.format(row.total)}</em></button>`).join("")}</div>` : '<p class="chart-empty">Nema otvorenih potraživanja.</p>';
}

function renderModernBars(target, entries, formatter) {
  const max = Math.max(1, ...entries.map(([, value]) => value));
  target.innerHTML = `<div class="modern-bars">${entries.map(([label, value]) => `<div class="modern-bar-row"><div><strong>${dashboardEscape(label)}</strong><span>${dashboardEscape(formatter(value))}</span></div><div class="modern-bar-track"><span style="width:${(value / max) * 100}%"></span></div></div>`).join("")}</div>`;
}

function dashboardCountryLabel(value) {
  const labels = { at: "Austrija", de: "Nemačka", rs: "Srbija", hr: "Hrvatska", austria: "Austrija", österreich: "Austrija", austrija: "Austrija", germany: "Nemačka", deutschland: "Nemačka", nemačka: "Nemačka", serbia: "Srbija", srbija: "Srbija", croatia: "Hrvatska", hrvatska: "Hrvatska" };
  return labels[String(value || "").trim().toLowerCase()] || String(value || "").trim() || "Bez države";
}

function renderRevenueBreakdown(clients, monthKey) {
  const packageTarget = document.getElementById("adminPackageChart"), countryTarget = document.getElementById("adminCountryChart");
  if (!packageTarget || !countryTarget) return;
  const totals = (field) => clients.reduce((result, client) => { const key = field === "country" ? dashboardCountryLabel(client.country) : client[field] || "Ostalo"; result[key] = (result[key] || 0) + invoiceAmount(client, monthKey); return result; }, {});
  const sorted = (object) => { const rows = Object.entries(object).sort((a, b) => b[1] - a[1]); return rows.length > 6 ? [...rows.slice(0, 5), ["Preostale grupe", rows.slice(5).reduce((sum, row) => sum + row[1], 0)]] : rows; };
  renderModernBars(packageTarget, sorted(totals("package")), (value) => currency.format(value));
  renderModernBars(countryTarget, sorted(totals("country")), (value) => currency.format(value));
}

function notificationClass(type) {
  if (type === "danger") return "danger";
  if (type === "warn") return "warn";
  return "ok";
}

const pendingAbsenceDecisions = new Map();

function pendingAdminRequests() {
  const requests = new Map((state.employeeAbsences || []).filter(item => item.status === "Zatraženo").map(item => [item.id, item]));
  pendingAbsenceDecisions.forEach((item, id) => requests.set(id, item));
  return [...requests.values()].sort((a, b) => String(a.requestedAt || a.startDate).localeCompare(String(b.requestedAt || b.startDate)));
}

function isPendingAbsenceNotification(notification) {
  const key = String(notification.key || "");
  return key.startsWith("absence-request-") && pendingAdminRequests().some(item => key === `absence-request-${item.id}`);
}

function renderPendingAdminRequests() {
  const header = document.querySelector(".main > .topbar");
  if (!header) return;
  let target = document.getElementById("adminPendingApprovals");
  if (!target) {
    target = document.createElement("section");
    target.id = "adminPendingApprovals";
    target.className = "pending-approvals";
    target.setAttribute("aria-label", "Zahtevi koji čekaju odluku administratora");
    header.after(target);
  }
  const requests = pendingAdminRequests();
  const wasOpen = target.querySelector("details")?.open;
  target.hidden = !requests.length;
  if (!requests.length) { target.innerHTML = ""; return; }
  target.innerHTML = `<details ${(wasOpen === undefined ? requests.length <= 3 : wasOpen) ? "open" : ""}><summary><strong>Zahtevi čekaju odluku <span class="pending-approval-count">${requests.length}</span></strong><span>Odobri ili odbij zahtev</span></summary><div class="pending-approval-list">${requests.map(item => {
    const busy = pendingAbsenceDecisions.has(item.id);
    return `<article class="pending-approval-row"><div><strong>${escapeInvoiceText(employeeById(item.employeeId)?.name || "Zaposleni")}</strong><span>${escapeInvoiceText(item.type)} · ${formatDate(item.startDate)} – ${formatDate(item.endDate)}</span>${item.note ? `<small>${escapeInvoiceText(item.note)}</small>` : ""}</div><div class="notification-actions"><button type="button" class="mini-action approve-absence" data-absence-id="${escapeInvoiceText(item.id)}" ${busy ? "disabled" : ""}>${busy ? "Čuvanje…" : "Odobri"}</button><button type="button" class="mini-action danger-action reject-absence" data-absence-id="${escapeInvoiceText(item.id)}" ${busy ? "disabled" : ""}>Odbij</button></div></article>`;
  }).join("")}</div></details>`;
  target.querySelectorAll(".approve-absence").forEach(button => button.addEventListener("click", () => approveAbsence(button.dataset.absenceId)));
  target.querySelectorAll(".reject-absence").forEach(button => button.addEventListener("click", () => rejectAbsence(button.dataset.absenceId)));
}

function isNotificationHidden(notification) {
  return !isPendingAbsenceNotification(notification) && notification.hiddenUntil && new Date(notification.hiddenUntil).getTime() > Date.now();
}

async function hideNotification(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const notification = (state.notifications || []).find((item) => item.id === id);
  if (!notification) return;
  if (isPendingAbsenceNotification(notification)) { showToast("Zahtev čeka odluku", "Prvo odobri ili odbij zahtev.", "warn"); return; }
  notification.hiddenUntil = addDays(currentDateKey(), 7);
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
  showToast("Sakriveno", "Obaveštenje je sklonjeno na 7 dana.", "info");
}

async function unhideNotification(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const notification = (state.notifications || []).find((item) => item.id === id);
  if (!notification) return;
  notification.hiddenUntil = "";
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
  showToast("Vraćeno", "Obaveštenje je ponovo aktivno.", "ok");
}

async function deleteNotification(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const notification = (state.notifications || []).find((item) => item.id === id);
  if (!notification) return;
  if (isPendingAbsenceNotification(notification)) { showToast("Zahtev čeka odluku", "Prvo odobri ili odbij zahtev.", "warn"); return; }
  state.dismissedNotificationKeys = state.dismissedNotificationKeys || [];
  if (notification.key && !state.dismissedNotificationKeys.includes(notification.key)) {
    state.dismissedNotificationKeys.push(notification.key);
    state.dismissedNotificationKeys = state.dismissedNotificationKeys.slice(-500);
  }
  state.notifications = state.notifications.filter((item) => item.id !== id);
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
  showToast("Obrisano", "Obaveštenje je trajno uklonjeno.", "ok");
}

function showAdminNotificationPopups(notifications) {
  const shown = JSON.parse(sessionStorage.getItem("shownAdminNotifications") || "[]");
  const nextShown = new Set(shown);
  notifications
    .filter((notification) => !isNotificationHidden(notification) && !nextShown.has(notification.key || notification.id))
    .slice(0, 3)
    .forEach((notification) => {
      showToast(notification.title, notification.message, notification.type);
      nextShown.add(notification.key || notification.id);
    });
  sessionStorage.setItem("shownAdminNotifications", JSON.stringify([...nextShown].slice(-50)));
}

function renderAdminNotifications() {
  const requests = pendingAdminRequests();
  const pendingNotifications = requests.map(item => ({ id: `required-absence-${item.id}`, key: `absence-request-${item.id}`, scope: "admin", type: "warn", title: "Zahtev za odsustvo", message: `${employeeById(item.employeeId)?.name || "Zaposleni"}: ${item.type}, ${formatDate(item.startDate)} – ${formatDate(item.endDate)}.` }));
  const scopedNotifications = [...pendingNotifications, ...(state.notifications || []).filter(notification => notification.scope === "admin" && !String(notification.key || "").startsWith("absence-request-"))];
  const activeNotifications = scopedNotifications.filter((notification) => !isNotificationHidden(notification));
  const hiddenNotifications = scopedNotifications.filter(isNotificationHidden);
  setText("adminNotificationCount", `${activeNotifications.length} aktivno`);
  const target = document.getElementById("adminNotificationList");
  if (!target) return;
  target.innerHTML = activeNotifications.length
    ? activeNotifications
        .map(
          (notification) => `
          <div class="setup-item alert-item ${notificationClass(notification.type)}">
            <strong>!</strong>
            <span>${escapeInvoiceText(notification.title)}<br />${escapeInvoiceText(notification.message)}</span>
            <div class="notification-actions">
              ${String(notification.key || "").startsWith("absence-request-")
                ? `<button class="mini-action approve-absence" data-absence-id="${escapeInvoiceText(String(notification.key).slice("absence-request-".length))}" type="button">Prihvati</button><button class="mini-action danger-action reject-absence" data-absence-id="${escapeInvoiceText(String(notification.key).slice("absence-request-".length))}" type="button">Odbij</button>`
                : `<button class="mini-action" data-hide-notification="${escapeInvoiceText(notification.id)}" type="button">Sakrij 7 dana</button><button class="mini-action danger-action" data-delete-notification="${escapeInvoiceText(notification.id)}" type="button">Obriši</button>`}
            </div>
          </div>`
        )
        .join("") +
      (hiddenNotifications.length
        ? `<div class="notification-archive">
          <strong>Sakrivena obaveštenja</strong>
          ${hiddenNotifications
            .map(
              (notification) => `
              <div class="setup-item">
                <span>${escapeInvoiceText(notification.title)}<br />Sakriveno do ${formatDate(notification.hiddenUntil)}</span>
                <div class="notification-actions">
                  <button class="mini-action" data-unhide-notification="${escapeInvoiceText(notification.id)}" type="button">Vrati</button>
                  <button class="mini-action danger-action" data-delete-notification="${escapeInvoiceText(notification.id)}" type="button">Obriši</button>
                </div>
              </div>`
            )
            .join("")}
        </div>`
        : "")
    : `<div class="empty-state">Nema obaveštenja za reakciju.</div>${
        hiddenNotifications.length
          ? `<div class="notification-archive">
          <strong>Sakrivena obaveštenja</strong>
          ${hiddenNotifications
            .map(
              (notification) => `
              <div class="setup-item">
                <span>${escapeInvoiceText(notification.title)}<br />Sakriveno do ${formatDate(notification.hiddenUntil)}</span>
                <div class="notification-actions">
                  <button class="mini-action" data-unhide-notification="${escapeInvoiceText(notification.id)}" type="button">Vrati</button>
                  <button class="mini-action danger-action" data-delete-notification="${escapeInvoiceText(notification.id)}" type="button">Obriši</button>
                </div>
              </div>`
            )
            .join("")}
        </div>`
          : ""
      }`;
  showAdminNotificationPopups(activeNotifications);
  target.querySelectorAll("[data-hide-notification]").forEach((button) => {
    button.addEventListener("click", () => hideNotification(button.dataset.hideNotification));
  });
  target.querySelectorAll("[data-unhide-notification]").forEach((button) => {
    button.addEventListener("click", () => unhideNotification(button.dataset.unhideNotification));
  });
  target.querySelectorAll("[data-delete-notification]").forEach((button) => {
    button.addEventListener("click", () => deleteNotification(button.dataset.deleteNotification));
  });
  target.querySelectorAll(".approve-absence").forEach((button) => {
    button.addEventListener("click", () => approveAbsence(button.dataset.absenceId));
  });
  target.querySelectorAll(".reject-absence").forEach((button) => {
    button.addEventListener("click", () => rejectAbsence(button.dataset.absenceId));
  });
}

function renderAdminClientSnapshot(clients) {
  const baseClients = clients;
  const rows = [...baseClients]
    .sort((a, b) => {
      const aStats = clientLeadStats(a);
      const bStats = clientLeadStats(b);
      return bStats.late - aStats.late || bStats.open - aStats.open || Number(b.revenue || 0) - Number(a.revenue || 0);
    })
    .slice(0, 6);
  setText("adminClientSnapshotCount", `${baseClients.length} klijenata`);
  const target = document.getElementById("adminClientSnapshotList");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows
        .map((client) => {
          const stats = clientLeadStats(client);
          const invoice = monthlyInvoice(client);
          const status = stats.late ? "danger" : stats.open ? "warn" : "ok";
          return `
          <div class="setup-item alert-item clickable-item ${status}" data-go-view="clients">
            <strong>${stats.open}</strong>
            <span>${escapeInvoiceText(client.name)}<br />${stats.contacted}/${stats.total} kontaktirano · ${stats.late} kasni · ${invoice.paymentStatus || "Nije plaćeno"}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema klijenata za izabrani filter.</div>`;
}

function renderAdminEmployeeRisk(monthKey) {
  const rows = (state.employees || [])
    .map((employee) => {
      const balance = employeeHourBalance(employee, monthKey);
      const expected = employeeExpectedHours(employee, monthKey);
      const hours = employeeMonthHours(employee.id, monthKey);
      return { employee, balance, expected, hours };
    })
    .filter(({ employee }) => employee.status === "Aktivan" && employee.active !== false)
    .sort((a, b) => a.balance - b.balance);
  const riskCount = rows.filter((row) => row.balance < 0 || row.hours > row.expected || employeeLateCount(row.employee.id, monthKey) >= 3).length;
  setText("adminEmployeeRiskCount", `${riskCount} odstupanja`);
  const target = document.getElementById("adminEmployeeRiskList");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows
        .map(({ employee, balance, expected, hours }) => {
          const lateStatus = employeeLateStatus(employee.id, monthKey);
          const status = balance < 0 || lateStatus.count > 3 ? "danger" : hours > expected || lateStatus.count === 3 ? "warn" : "ok";
          return `
          <div class="setup-item alert-item clickable-item employee-hours-row ${status}" data-go-view="employees" data-select-shortcut-employee="${escapeInvoiceText(employee.id)}">
            <strong>${formatHourBalance(balance)}</strong>
            <span>${escapeInvoiceText(employee.name)}<br />${formatHours(hours)}h od ${formatHours(expected)}h · ${formatHours(employeeWeeklyHoursForMonth(employee, monthKey))}h nedeljno<br />${employeeCarryoverLabel(employee, monthKey)} · ${lateStatus.label}</span>
            <button class="mini-action" data-view-employee-activities="${escapeInvoiceText(employee.id)}" type="button">Vidi aktivnosti</button>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema zaposlenih za prikaz.</div>`;
  target.querySelectorAll("[data-view-employee-activities]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      openEmployeeActivitiesDialog(button.dataset.viewEmployeeActivities, monthKey);
    });
  });
}

function openEmployeeActivitiesDialog(employeeId, monthKey = currentMonthKey()) {
  const employee = employeeById(employeeId);
  if (!employee) return;
  const logs = (state.employeeWorkLogs || [])
    .filter((log) => log.employeeId === employeeId && String(log.date || "").startsWith(monthKey))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  let dialog = document.getElementById("employeeActivitiesDialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "employeeActivitiesDialog";
    dialog.className = "employee-activities-dialog";
    document.body.append(dialog);
  }
  const totalMinutes = logs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
  dialog.innerHTML = `<div class="employee-activities-dialog-card">
    <div class="panel-head"><div><p class="eyebrow">${monthLabel(monthKey)}</p><h2>${escapeInvoiceText(employee.name)} · aktivnosti</h2></div><button class="icon-button" data-close-employee-activities type="button">×</button></div>
    <div class="employee-activities-summary"><strong>${logs.length}</strong><span>aktivnosti</span><strong>${totalMinutes} min</strong><span>ukupno</span></div>
    <div class="employee-activities-detail-list">${logs.length ? logs.map((log) => `<article><div><strong>${escapeInvoiceText(log.activityName || "Rad")}</strong><span>${escapeInvoiceText(workActivityCategoryLabel(log.activityCategory || "Ostalo"))} · ${formatDate(log.date)}</span></div><b>${window.MarketizoCosts.minutes(log)} min</b><p>${escapeInvoiceText(workLogClientLabel(log))}${log.note ? ` · ${escapeInvoiceText(log.note)}` : ""}</p></article>`).join("") : `<div class="empty-state">Nema aktivnosti za izabrani mesec.</div>`}</div>
  </div>`;
  dialog.querySelector("[data-close-employee-activities]").addEventListener("click", () => dialog.close());
  dialog.showModal();
}

function renderBackupStatus() {
  const target = document.getElementById("backupStatusList");
  if (!target) return;
  const lastBackup = state.backup?.lastDownloadedAt ? new Date(state.backup.lastDownloadedAt).toLocaleString("sr-Latn-RS") : "nije skinut";
  const isToday = state.backup?.lastDownloadedAt?.slice(0, 10) === currentDateKey();
  target.innerHTML = `
    <div class="setup-item alert-item ${isToday ? "ok" : "warn"}">
      <strong>${isToday ? "OK" : "!"}</strong>
      <span>Poslednji backup: ${lastBackup}<br />Preporučena lokacija: ${state.backup?.recommendedLocation || "Google Drive / Marketizo Backups"}</span>
    </div>
    <div class="setup-item">
      <strong>JSON</strong>
      <span>Lokalno ne može potpuno automatski da skida fajl bez servera. Dugme skida backup koji čuvaš u Drive/iCloud folder.</span>
    </div>`;
}

function contractDownloadLink(client, label, className = "document-link") {
  const filename = client.contractFileName || "ugovor";
  if (client.contractFileAvailable) return `<a class="${className}" href="#contract-${encodeURIComponent(client.id)}" data-contract-client-id="${escapeInvoiceText(client.id)}" data-contract-filename="${escapeInvoiceText(filename)}">${escapeInvoiceText(label || filename)}</a>`;
  if (/^data:[a-zA-Z0-9.+/-]+;base64,/.test(client.contractFileData || "")) return `<a class="${className}" href="${escapeInvoiceText(client.contractFileData)}" download="${escapeInvoiceText(filename)}">${escapeInvoiceText(label || filename)}</a>`;
  return escapeInvoiceText(client.contractFileName || "Ugovor nije uploadovan");
}
document.addEventListener("click", async (event) => {
  const anchor = event.target?.closest?.("[data-contract-client-id]");
  if (!anchor) return;
  event.preventDefault();
  if (anchor.dataset.downloading) return;
  anchor.dataset.downloading = "true";
  try {
    const result = await window.MarketizoRemote.downloadContract(anchor.dataset.contractClientId, anchor.dataset.contractFilename);
    if (!result.ok) showToast("Ugovor nije preuzet", result.error, "warn");
  } finally { delete anchor.dataset.downloading; }
});

function renderContractExpiryList() {
  const target = document.getElementById("contractExpiryList");
  if (!target) return;
  const today = currentDateKey();
  const rows = dashboardContractRows();
  target.innerHTML = rows.length
    ? rows
        .map(({ client, endDate }) => {
          const fileLabel = contractDownloadLink(client);
          return `
          <div class="setup-item alert-item warn">
            <strong>${daysBetween(today, endDate)}</strong>
            <span>${escapeInvoiceText(client.name)} · ističe ${formatDate(endDate)}<br />${fileLabel}${client.contractNote ? ` · ${escapeInvoiceText(client.contractNote)}` : ""}</span>
            <button class="mini-action" type="button" data-dismiss-contract="${escapeInvoiceText(client.id)}" data-contract-end="${endDate}" aria-label="Ukloni upozorenje za ${escapeInvoiceText(client.name)}">Ukloni</button>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema ugovora koji ističu u narednih 30 dana.</div>`;
  target.querySelectorAll("[data-dismiss-contract]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const key = `contract-expiry-${button.dataset.dismissContract}-${button.dataset.contractEnd}`;
    state.dismissedNotificationKeys = [...new Set([...(state.dismissedNotificationKeys || []), key])].slice(-500);
    state.notifications = (state.notifications || []).filter((item) => item.key !== key);
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Uklonjeno", "Upozorenje za ugovor je uklonjeno. Ugovor je sačuvan.", "ok");
  }));
}

function renderMonthlyInvoices(clients, monthKey) {
  clients = clientsForInvoiceMonth(clients, monthKey);
  const statusFor = (client) => {
    const invoice = monthlyInvoice(client, monthKey);
    if (invoice.paymentStatus === "Plaćeno") return "paid";
    if (invoice.invoiceStatus === "Poslat") return "sent";
    return "unpaid";
  };
  const groups = [
    ["paid", "Plaćeni", "Plaćeno"],
    ["sent", "Poslati, čekaju uplatu", "Poslat"],
    ["unpaid", "Nisu plaćeni / nisu poslati", "Nije plaćeno"],
  ];
  const renderClient = (client) => {
      const invoice = monthlyInvoice(client, monthKey);
      const paidAmount = invoicePaidAmount(client, monthKey);
      const remainingAmount = invoiceRemainingAmount(client, monthKey);
      const payments = invoicePaymentEntries(invoice);
      return `<div class="invoice-compact-row">
        <div class="invoice-row-main"><div class="invoice-compact-client"><strong>${escapeInvoiceText(client.name)}</strong><span>${escapeInvoiceText(client.country)} · naplata ${client.billingDay || 1}.</span></div>
        <strong class="invoice-compact-amount">${currency.format(invoiceAmount(client, monthKey))}</strong>
        <label>Račun
          <select class="table-select" data-invoice-client="${escapeInvoiceText(client.id)}" data-invoice-field="invoiceStatus">
            ${option("Nije poslat", invoice.invoiceStatus)}
            ${option("Poslat", invoice.invoiceStatus)}
          </select>
        </label>
        <label>Plaćanje
          <select class="table-select" data-invoice-client="${escapeInvoiceText(client.id)}" data-invoice-field="paymentStatus">
            ${option("Nije plaćeno", invoice.paymentStatus)}
            ${option("Delimično", invoice.paymentStatus)}
            ${option("Plaćeno", invoice.paymentStatus)}
            ${option("Kasni", invoice.paymentStatus)}
          </select>
        </label>
        </div>
        <details class="invoice-row-details"><summary>Detalji</summary><div class="invoice-detail-content">
        <label>Način
          <select class="table-select" data-invoice-client="${escapeInvoiceText(client.id)}" data-invoice-field="paymentMethod">
            ${option("Firma", invoice.paymentMethod)}
            ${option("Keš", invoice.paymentMethod)}
          </select>
        </label>
        <div class="invoice-payment-balance"><strong>Uplaćeno ${currency.format(paidAmount)}</strong><span>Preostalo ${currency.format(remainingAmount)}</span></div>
        <form class="invoice-payment-form" data-invoice-payment-form="${escapeInvoiceText(client.id)}">
          <label>Datum<input name="date" type="date" value="${currentDateKey()}" required /></label>
          <label>Iznos<input name="amount" type="number" min="0.01" step="0.01" max="${remainingAmount || invoiceAmount(client, monthKey)}" required /></label>
          <label>Komentar<input name="note" type="text" maxlength="160" placeholder="Npr. prva rata" /></label>
          <button class="secondary-button" type="submit">Dodaj uplatu</button>
        </form>
        <div class="invoice-payment-history">${payments.length ? payments.map((payment) => `<div><span>${formatDate(payment.date)} · ${currency.format(Number(payment.amount || 0))}${payment.note ? ` · ${escapeInvoiceText(payment.note)}` : ""}</span><button type="button" data-delete-invoice-payment="${escapeInvoiceText(payment.id)}" data-invoice-client="${escapeInvoiceText(client.id)}">Obriši</button></div>`).join("") : `<small>Nema pojedinačnih uplata.</small>`}</div>
        <button class="invoice-month-remove danger-action" type="button" data-remove-invoice-client="${escapeInvoiceText(client.id)}" data-invoice-month="${monthKey}">Ukloni iz meseca</button>
        </div></details>
      </div>`;
  };
  const sorted = [...clients].sort((a, b) => invoiceAmount(b, monthKey) - invoiceAmount(a, monthKey));
  const target = document.getElementById("invoiceStatusGroups");
  if (target) {
    target.innerHTML = groups.map(([key, label, badge]) => {
      const entries = sorted.filter((client) => statusFor(client) === key);
      const total = entries.reduce((sum, client) => sum + invoiceAmount(client, monthKey), 0);
      return `<details class="invoice-status-group invoice-status-${key}" data-invoice-group="${key}" ${openInvoiceGroups.has(key) ? "open" : ""}>
        <summary><span class="invoice-status-dot"></span><strong>${escapeInvoiceText(label)}</strong><span>${entries.length} klijenata</span><b>${currency.format(total)}</b><em>${badge}</em></summary>
        <div class="invoice-status-list">${entries.length ? entries.map(renderClient).join("") : `<div class="empty-state">Nema klijenata u ovoj grupi.</div>`}</div>
      </details>`;
    }).join("");
    target.querySelectorAll("[data-invoice-group]").forEach((details) => {
      details.addEventListener("toggle", () => {
        const key = details.dataset.invoiceGroup;
        if (details.open) openInvoiceGroups.add(key);
        else openInvoiceGroups.delete(key);
      });
    });
  }
  document.getElementById("monthlyInvoiceRows").innerHTML = "";
  bindInvoiceControls();
}

function bindInvoiceControls() {
  document.querySelectorAll("select[data-invoice-client][data-invoice-field]").forEach((control) => {
    control.dataset.invoiceMonth = selectedMonthKey();
    control.addEventListener("change", () => queueInvoiceStatusChange(control));
  });
  updateInvoiceStatusSaveNotice();
  document.querySelectorAll("[data-invoice-payment-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

      event.preventDefault();
      const client = state.clients.find((item) => item.id === form.dataset.invoicePaymentForm);
      if (!client) return;
      const invoice = monthlyInvoice(client);
      const data = new FormData(form);
      const amount = Number(data.get("amount") || 0);
      const remaining = invoiceRemainingAmount(client);
      if (amount <= 0 || amount > remaining + 0.001) {
        showToast("Proveri iznos", `Možeš uneti najviše ${currency.format(remaining)}.`, "warn");
        return;
      }
      invoice.payments = invoicePaymentEntries(invoice);
      invoice.payments.push({ id: crypto.randomUUID(), date: data.get("date"), amount, note: String(data.get("note") || "").trim(), createdAt: new Date().toISOString() });
      invoice.paidAmount = invoicePaidAmount(client);
      invoice.paymentStatus = invoiceRemainingAmount(client) <= 0.001 ? "Plaćeno" : "Delimično";
      invoice.paidAt = invoice.paymentStatus === "Plaćeno" ? new Date().toISOString() : "";
      client.paymentStatus = invoice.paymentStatus;
      if (!(await confirmAdminSave(_confirmedBefore))) return;
      renderAll();
      showToast("Uplata sačuvana", `${client.name}: evidentirano ${currency.format(amount)}.`, "ok");
    });
  });
  document.querySelectorAll("[data-delete-invoice-payment]").forEach((button) => {
    button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

      const client = state.clients.find((item) => item.id === button.dataset.invoiceClient);
      if (!client || !confirm("Obrisati ovu uplatu?")) return;
      const invoice = monthlyInvoice(client);
      invoice.payments = invoicePaymentEntries(invoice).filter((payment) => payment.id !== button.dataset.deleteInvoicePayment);
      invoice.paidAmount = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
      invoice.paymentStatus = invoice.paidAmount >= invoiceAmount(client) ? "Plaćeno" : invoice.paidAmount > 0 ? "Delimično" : "Nije plaćeno";
      invoice.paidAt = invoice.paymentStatus === "Plaćeno" ? new Date().toISOString() : "";
      client.paymentStatus = invoice.paymentStatus;
      if (!(await confirmAdminSave(_confirmedBefore))) return;
      renderAll();
      showToast("Uplata obrisana", `${client.name}: stanje računa je preračunato.`, "ok");
    });
  });
  document.querySelectorAll("[data-remove-invoice-client]").forEach((button) => {
    button.addEventListener("click", async () => {
      const client = state.clients.find((item) => item.id === button.dataset.removeInvoiceClient);
      const monthKey = button.dataset.invoiceMonth;
      const invoice = client?.invoices?.[monthKey];
      if (!client || !invoice) return;
      if (!confirm(`Ukloniti ${client.name} samo iz računa za ${monthLabel(monthKey)}? Klijent ostaje u bazi.`)) return;

      const previousInvoice = structuredClone(invoice);
      const previousExcludedMonths = Array.isArray(client.invoiceExcludedMonths) ? [...client.invoiceExcludedMonths] : [];
      client.invoiceExcludedMonths = [...new Set([...previousExcludedMonths, monthKey])];
      delete client.invoices[monthKey];
      button.disabled = true;
      let result;
      try {
        result = await saveState();
      } catch (error) {
        result = { ok: false, error: error?.message || "Online čuvanje nije uspelo." };
      }
      if (!result?.ok) {
        client.invoices[monthKey] = previousInvoice;
        client.invoiceExcludedMonths = previousExcludedMonths;
        saveState({ remote: false });
        renderAll();
        showToast("Nije sačuvano", result?.error || "Online baza nije potvrdila izmenu. Pokušaj ponovo.", "warn");
        return;
      }
      renderAll();
      showToast("Uklonjeno iz meseca", `${client.name} više nije u računima za ${monthLabel(monthKey)}.`, "ok");
    });
  });
}

function renderInvoiceSummary(clients, monthKey) {
  clients = clientsForInvoiceMonth(clients, monthKey);
  const summary = clients.reduce(
    (acc, client) => {
      const invoice = monthlyInvoice(client, monthKey);
      const key = invoice.paymentStatus === "Plaćeno" ? "Plaćeno" : invoice.invoiceStatus === "Poslat" ? "Poslat nije plaćeno" : "Račun nije poslat";
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    },
    {}
  );
  renderBars("adminPaymentBars", summary, "");
}

function renderInvoiceCarryover(clients, monthKey) {
  const previousMonth = shiftMonth(monthKey, -1);
  setText("invoiceCarryoverTitle", `Otvoreni računi iz ${monthLabel(previousMonth)}`);
  if (monthKey <= "2026-08") {
    setText("invoiceCarryoverCount", "0 otvorenih");
    const initialTarget = document.getElementById("invoiceCarryoverList");
    if (initialTarget) initialTarget.innerHTML = `<div class="empty-state">Praćenje prenosa otvorenih računa počinje od avgusta 2026.</div>`;
    return;
  }
  const open = financeClientsForMonth(clients, previousMonth).filter((client) => invoiceRemainingAmount(client, previousMonth) > 0);
  setText("invoiceCarryoverCount", `${open.length} otvorenih`);
  const target = document.getElementById("invoiceCarryoverList");
  if (!target) return;
  const sent = open.filter((client) => monthlyInvoice(client, previousMonth).invoiceStatus === "Poslat");
  const notSent = open.filter((client) => monthlyInvoice(client, previousMonth).invoiceStatus !== "Poslat");
  const carryoverGroup = (items, key, label) => `<details class="invoice-status-group invoice-status-${key}">
    <summary><span class="invoice-status-dot"></span><strong>${escapeInvoiceText(label)}</strong><span>${items.length} klijenata</span><b>${currency.format(items.reduce((sum, client) => sum + invoiceRemainingAmount(client, previousMonth), 0))}</b></summary>
    <div class="invoice-status-list">${items.map((client) => {
        const invoice = monthlyInvoice(client, previousMonth);
        return `<div class="setup-item carryover-item invoice-carryover-compact">
          <strong>${currency.format(invoiceRemainingAmount(client, previousMonth))}</strong>
          <span>${escapeInvoiceText(client.name)}<br />${monthLabel(previousMonth)} · ${invoice.invoiceStatus} · ${invoice.paymentStatus}</span>
        </div>`;
      }).join("") || `<div class="empty-state">Nema klijenata u ovoj grupi.</div>`}</div></details>`;
  target.innerHTML = open.length
    ? carryoverGroup(sent, "sent", "Poslati, čekaju uplatu") + carryoverGroup(notSent, "unpaid", "Nisu poslati / nisu plaćeni")
    : `<div class="empty-state">Nema otvorenih računa za prenos iz ${monthLabel(previousMonth)}.</div>`;
}

function option(value, selected, label = value) {
  return `<option value="${escapeInvoiceText(value)}" ${String(value) === String(selected) ? "selected" : ""}>${escapeInvoiceText(label)}</option>`;
}

function packageOption(value, selected) {
  return `<option value="${escapeInvoiceText(value)}" ${normalizePackage(selected) === value ? "selected" : ""}>${displayPackage(value)}</option>`;
}

function bindEditButtons() {
  document.querySelectorAll("[data-edit-client]").forEach((button) => {
    button.addEventListener("click", () => openEditClient(button.dataset.editClient));
  });
  document.querySelectorAll("[data-archive-client]").forEach((button) => {
    button.addEventListener("click", () => archiveClient(button.dataset.archiveClient));
  });
  document.querySelectorAll("[data-delete-client]").forEach((button) => {
    button.addEventListener("click", () => deleteClient(button.dataset.deleteClient));
  });
}

async function archiveClient(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const client = state.clients.find((item) => item.id === id);
  if (!client) return;
  client.status = client.status === "Arhiviran" ? "Neaktivan" : "Arhiviran";
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
}

async function deleteClient(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const client = state.clients.find((item) => item.id === id);
  if (!client) return;
  if (!confirm(`Obrisati klijenta: ${client.name}? Brišu se i njegovi leadovi i sales osobe.`)) return;
  state.clients = state.clients.filter((item) => item.id !== id);
  state.leads = (state.leads || []).filter((lead) => lead.client !== client.name);
  state.teamMembers = (state.teamMembers || []).filter((member) => member.client !== client.name);
  if (selectedPortalClientId === id) selectedPortalClientId = state.clients[0]?.id || "";
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
}

function openEditClient(id) {
  const client = state.clients.find((item) => item.id === id);
  if (!client) return;
  const form = document.getElementById("editClientForm");
  setText("editClientTitle", client.name);
  form.elements.id.value = client.id;
  if (form.elements.billingFrequency) form.elements.billingFrequency.value = client.billingFrequency === "once" ? "once" : "monthly";
  form.querySelectorAll('[name^="billing_"]').forEach(input=>{if(input.type==="checkbox")input.checked=false;else input.value="";});
  for (const [key,value] of Object.entries(clientBillingDefaults(client))) {
    const input=form.elements["billing_"+key];if(input){if(input.type==="checkbox")input.checked=value===true;else input.value=value || "";}
  }
  if(form.elements.billing_taxMode){form.elements.billing_taxMode.value=['reverse-charge','exempt'].includes(client.billingProfile?.taxMode)?'exempt':'standard20';form.elements.billing_taxFreeMode.value=client.billingProfile?.taxMode==='reverse-charge'?'reverse-charge':'exempt';}
  refreshBillingRouting(form,client);
  form.elements.name.value = client.name || "";
  form.elements.niche.value = client.niche || "";
  form.elements.country.value = client.country || "Austrija";
  form.elements.package.value = normalizePackage(client.package);
  form.elements.revenue.value = Number(client.revenue || 0);
  form.elements.contractMonths.value = String(client.contractMonths || 3);
  form.elements.startDate.value = client.startDate || "";
  form.elements.invoiceStartMonth.value = invoiceStartMonthFor(client);
  form.elements.status.value = normalizeClientStatus(client.status);
  form.elements.billingDay.value = Number(client.billingDay || 1);
  form.elements.contactName.value = client.contactName || "";
  form.elements.contactPhone.value = client.contactPhone || "";
  form.elements.email.value = client.email ?? client.billingProfile?.email ?? (/@marketizo\.local$/i.test(client.loginEmail||"")?"":client.loginEmail||"");
  form.elements.contractNote.value = client.contractNote || "";
  document.getElementById("editClientModal").showModal();
}

function renderPackageSummary(clients) {
  const packages = clients.reduce((acc, client) => {
    const packageName = displayPackage(client.package || "Bez paketa") + (client.billingFrequency === "once" ? " · jednokratno" : "");
    if (!acc[packageName]) acc[packageName] = { count: 0, total: 0, once: client.billingFrequency === "once" };
    acc[packageName].count += 1;
    acc[packageName].total += Number(client.revenue || 0);
    return acc;
  }, {});
  document.getElementById("adminPackageSummary").innerHTML = Object.entries(packages)
    .map(
      ([packageName, info]) => `
      <div class="setup-item">
        <strong>${info.count}</strong>
        <span>${info.count === 1 ? "1 klijent" : `${info.count} klijenata`} · ${packageName} · ${currency.format(info.total)}${info.once ? " · jednokratno" : "/mes"}</span>
      </div>`
    )
    .join("");
}

function renderStatusSummary(clients) {
  const target = document.getElementById("adminStatusSummary");
  if (!target) return;
  const statuses = clients.reduce((acc, client) => {
    const status = client.status || "Aktivan";
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});
  target.innerHTML = Object.entries(statuses)
    .map(
      ([status, count]) => `
      <div class="setup-item">
        <strong>${count}</strong>
        <span>${status}</span>
      </div>`
    )
    .join("");
}

function displayPackage(packageName) {
  if (packageName === "Lead Guarantee") return "Starter 997€";
  if (packageName === "Internal Growth" || packageName === "Internal") return "Interno";
  if (packageName === "Starter") return "Starter 997€";
  if (packageName === "Business") return "Business 1497€";
  if (packageName === "Enterprise") return "Enterprise 1997€";
  return packageName || "Bez paketa";
}

function formatDate(value) {
  if (!value) return "nije unet";
  return new Date(value).toLocaleDateString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function employeeMonthKey() {
  return employeeMonthFilter || currentMonthKey();
}

function employeeById(id) {
  return state.employees.find((employee) => employee.id === id);
}

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(value, days) {
  const date = typeof value === "string" ? parseDate(value) : new Date(value);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

function monthDayKeys(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  const days = new Date(year, month, 0).getDate();
  return Array.from({ length: days }, (_, index) => `${monthKey}-${String(index + 1).padStart(2, "0")}`);
}

function dateRangeKeys(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (start > end) return [];
  const days = [];
  for (let current = start; current <= end; current.setDate(current.getDate() + 1)) {
    days.push(dateKey(current));
  }
  return days;
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dateKey(new Date(year, month - 1, day));
}

function austrianHolidayMap(year) {
  const easter = easterSunday(year);
  return {
    [`${year}-01-01`]: "Neujahr",
    [`${year}-01-06`]: "Heilige Drei Könige",
    [addDays(easter, 1)]: "Ostermontag",
    [`${year}-05-01`]: "Staatsfeiertag",
    [addDays(easter, 39)]: "Christi Himmelfahrt",
    [addDays(easter, 50)]: "Pfingstmontag",
    [addDays(easter, 60)]: "Fronleichnam",
    [`${year}-08-15`]: "Mariä Himmelfahrt",
    [`${year}-10-26`]: "Nationalfeiertag",
    [`${year}-11-01`]: "Allerheiligen",
    [`${year}-12-08`]: "Mariä Empfängnis",
    [`${year}-12-25`]: "Weihnachten",
    [`${year}-12-26`]: "Stephanstag",
  };
}

function publicHolidayName(value) {
  const year = Number(value.slice(0, 4));
  return austrianHolidayMap(year)[value] || "";
}

function companySpecialDayName(value) {
  if (["2026-12-24", "2026-12-31"].includes(value)) return "Plaćen neradni dan — kolektivni ugovor";
  if (value.endsWith("-12-24")) return "24.12. poseban radni dan";
  if (value.endsWith("-12-31")) return "31.12. poseban radni dan";
  return "";
}

function isWeekend(value) {
  const day = parseDate(value).getDay();
  return day === 0 || day === 6;
}

function isAustrianWorkingDay(value) {
  return !isWeekend(value) && !publicHolidayName(value) && !["2026-12-24", "2026-12-31"].includes(value);
}

function workdayKeysBetween(startDate, endDate) {
  return dateRangeKeys(startDate, endDate).filter(isAustrianWorkingDay);
}

function workdaysInMonth(monthKey) {
  return monthDayKeys(monthKey).filter(isAustrianWorkingDay);
}

function absenceWorkdays(absence) {
  return workdayKeysBetween(absence.startDate, absence.endDate);
}

function employeeYearAbsenceDays(employeeId, year, type) {
  const calculate = () => {
  const employee = employeeById(employeeId);
  const openingUsed = type === "Godišnji odmor" && year === Number(currentDateKey().slice(0, 4)) ? parseNumber(employee?.openingVacationUsed || 0) : 0;
  const overrides = employee?.monthlyAbsenceDays || {};
  const overriddenMonths = new Set(Object.keys(overrides).filter((monthKey) => monthKey.startsWith(`${year}-`)));
  const overriddenDays = [...overriddenMonths].reduce((sum, monthKey) => {
    const monthValues = overrides[monthKey] || {};
    return sum + (type ? (parseNumber(monthValues[type] || 0) + (type === "Godišnji odmor" ? parseNumber(monthValues["Kolektivni odmor"] || 0) : 0)) : Object.values(monthValues).reduce((monthSum, value) => monthSum + parseNumber(value || 0), 0));
  }, 0);
  return openingUsed + overriddenDays + state.employeeAbsences
    .filter((absence) => absence.employeeId === employeeId && (absence.type === type || (type === "Godišnji odmor" && absence.type === "Kolektivni odmor")) && absence.status === "Odobreno")
    .reduce((sum, absence) => {
      const days = absenceWorkdays(absence).filter((day) => day.startsWith(`${year}-`) && !overriddenMonths.has(day.slice(0, 7)));
      return sum + days.length;
    }, 0);
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeYearAbsenceDays", employeeId, year, type]), calculate) : calculate();
}

function vacationUtcDate(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function vacationAnniversary(startDate, years) {
  const start = vacationUtcDate(startDate);
  const result = new Date(start);
  result.setUTCFullYear(result.getUTCFullYear() + years);
  return result;
}

function employeeVacationSnapshot(employee, referenceDate = currentDateKey()) {
  const annualAllowance = parseNumber(employee?.vacationDays ?? 25, 25);
  if (!employee?.startDate) return { earned: annualAllowance, used: 0, left: annualAllowance };
  const start = vacationUtcDate(employee.startDate);
  const reference = vacationUtcDate(referenceDate);
  if (reference < start) return { earned: 0, used: 0, left: 0 };

  let completedYears = 0;
  while (vacationAnniversary(employee.startDate, completedYears + 1) <= reference) completedYears += 1;
  let currentEntitlement = annualAllowance;
  if (completedYears === 0) {
    const sixMonths = new Date(start);
    sixMonths.setUTCMonth(sixMonths.getUTCMonth() + 6);
    if (reference < sixMonths) {
      const yearEnd = vacationAnniversary(employee.startDate, 1);
      const elapsedDays = Math.max((reference - start) / 86400000 + 1, 0);
      const periodDays = Math.max((yearEnd - start) / 86400000, 1);
      currentEntitlement = (annualAllowance * elapsedDays) / periodDays;
    }
  }

  const earned = Math.round((completedYears * annualAllowance + currentEntitlement) * 100) / 100;
  const firstYear = Number(String(employee.startDate).slice(0, 4));
  const lastYear = reference.getUTCFullYear();
  let used = 0;
  for (let year = firstYear; year <= lastYear; year += 1) {
    used += employeeYearAbsenceDays(employee.id, year, "Godišnji odmor");
  }
  const overriddenMonths = new Set(Object.keys(employee.monthlyAbsenceDays || {}));
  const reserved = (state.employeeAbsences || [])
    .filter((absence) => absence.employeeId === employee.id && ["Godišnji odmor", "Kolektivni odmor"].includes(absence.type) && absence.status === "Odobreno")
    .reduce((sum, absence) => sum + absenceWorkdays(absence).filter((day) => day > referenceDate && day.slice(0, 4) <= String(lastYear) && !overriddenMonths.has(day.slice(0, 7))).length, 0);
  used = Math.round((used - reserved) * 100) / 100;
  return { earned, used, reserved, left: Math.round((earned - used - reserved) * 100) / 100 };
}

function employeeVacationAllowance(employee, year) {
  const currentYear = Number(currentDateKey().slice(0, 4));
  const referenceDate = year === currentYear ? currentDateKey() : `${year}-12-31`;
  return employeeVacationSnapshot(employee, referenceDate).earned;
}

function formatVacationDays(value) {
  return Number(value || 0).toLocaleString("sr-RS", { maximumFractionDigits: 2 });
}

function employeeMonthAbsenceDays(employeeId, monthKey, type = "") {
  const employee = employeeById(employeeId);
  const override = employee?.monthlyAbsenceDays?.[monthKey];
  if (override) {
    return type
      ? parseNumber(override[type] || 0)
      : Object.values(override).reduce((sum, value) => sum + parseNumber(value || 0), 0);
  }
  return state.employeeAbsences
    .filter((absence) => absence.employeeId === employeeId && absence.status === "Odobreno" && (!type || absence.type === type))
    .reduce((sum, absence) => {
      const days = absenceWorkdays(absence).filter((day) => day.startsWith(monthKey));
      return sum + days.length;
    }, 0);
}

function employeeMonthHours(employeeId, monthKey) {
  const calculate = () => {
  const loggedHours = state.employeeWorkLogs
    .filter((log) => log.employeeId === employeeId && String(log.date || "").startsWith(monthKey))
    .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
  const penaltyHours = employeeMonthLatePenaltyHours(employeeId, monthKey);
  const adjustmentHours = employeeMonthHourDeductionMinutes(employeeId, monthKey) / 60;
  return Math.round((loggedHours - penaltyHours - adjustmentHours) * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeMonthHours", employeeId, monthKey]), calculate) : calculate();
}

function employeeMonthHourDeductionMinutes(employeeId, monthKey) {
  const calculate = () => {
  return (state.employeeHourAdjustments || [])
    .filter((adjustment) => adjustment.employeeId === employeeId && String(adjustment.date || "").startsWith(monthKey))
    .reduce((sum, adjustment) => sum + Math.max(0, Number(adjustment.minutes || 0)), 0);
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeMonthHourDeductionMinutes", employeeId, monthKey]), calculate) : calculate();
}

function employeeMonthRawHours(employeeId, monthKey) {
  const calculate = () => {
  return state.employeeWorkLogs
    .filter((log) => log.employeeId === employeeId && String(log.date || "").startsWith(monthKey))
    .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeMonthRawHours", employeeId, monthKey]), calculate) : calculate();
}

function employeeMonthLatePenaltyHours(employeeId, monthKey) {
  const calculate = () => {
  return (state.employeeLateRecords || [])
    .filter((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey))
    .reduce((sum, record) => sum + Math.max(15, Number(record.penaltyMinutes || record.minutes || 0)) / 60, 0);
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeMonthLatePenaltyHours", employeeId, monthKey]), calculate) : calculate();
}

function employeeLateCount(employeeId, monthKey) {
  return (state.employeeLateRecords || []).filter((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey)).length;
}

function employeeLateStatus(employeeId, monthKey) {
  const count = employeeLateCount(employeeId, monthKey);
  if (count > 3) return { count, className: "danger", label: `${count}/3 kašnjenja · razgovor` };
  if (count === 3) return { count, className: "warn", label: `${count}/3 kašnjenja · poslednje` };
  return { count, className: "ok", label: `${count}/3 kašnjenja` };
}

function employeeWeeklyHoursForMonth(employee, monthKey, fallback = 38.5) {
  // Historical month targets must come from the saved employment schedule.
  if (employee?.endDate && monthKey > employee.endDate.slice(0, 7)) return 0;
  return window.MarketizoCosts.weeklyHours(employee, monthKey);
}

function scheduledMinutesForDate(weeklyHours, date) {
  const day = new Date(`${date}T12:00:00`).getDay();
  if (day < 1 || day > 5) return 0;
  const hours = parseNumber(weeklyHours || 0, 0);
  // Full-time attendance target includes the break: Mon-Thu 510 min; Friday 420 min from 2026-10-30 (previously 390).
  if (hours >= 38) return day === 5 ? (date >= "2026-10-30" ? 420 : 390) : 510;
  return Math.round((hours * 60) / 5);
}

function employeeExpectedHours(employee, monthKey) {
  const calculate = () => {
  const weeklyHours = parseNumber(employeeWeeklyHoursForMonth(employee, monthKey), 38.5);
  const eligibleWorkdays = workdaysInMonth(monthKey).filter((day) =>
    (!employee.startDate || day >= employee.startDate) &&
    (!employee.endDate || day <= employee.endDate) &&
    !(state.employeeAbsences || []).some((absence) => absence.employeeId === employee.id && absence.status === "Odobreno" && day >= absence.startDate && day <= absence.endDate)
  );
  return Math.round(eligibleWorkdays.reduce((sum, day) => sum + scheduledMinutesForDate(weeklyHours, day), 0) / 60 * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeExpectedHours", employee.id, monthKey]), calculate) : calculate();
}

function employeeExpectedHoursToDate(employee, monthKey) {
  const calculate = () => {
  const selectedMonth = monthIndex(monthKey);
  const currentMonth = monthIndex(currentMonthKey());
  if (selectedMonth < currentMonth) return employeeExpectedHours(employee, monthKey);
  if (selectedMonth > currentMonth) return 0;

  const today = currentDateKey();
  const weeklyHours = parseNumber(employeeWeeklyHoursForMonth(employee, monthKey), 38.5);
  const elapsedWorkdays = workdaysInMonth(monthKey).filter((day) =>
    day < today &&
    (!employee.startDate || day >= employee.startDate) &&
    (!employee.endDate || day <= employee.endDate) &&
    !(state.employeeAbsences || []).some((absence) =>
      absence.employeeId === employee.id &&
      absence.status === "Odobreno" &&
      day >= absence.startDate &&
      day <= absence.endDate
    )
  );
  return Math.round(elapsedWorkdays.reduce((sum, day) => sum + scheduledMinutesForDate(weeklyHours, day), 0) / 60 * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeExpectedHoursToDate", employee.id, monthKey]), calculate) : calculate();
}

function employeeMonthlyHoursPreview(weeklyHours, monthKey, startDate = "") {
  const eligibleWorkdays = workdaysInMonth(monthKey).filter((day) => !startDate || day >= startDate);
  return {
    days: eligibleWorkdays.length,
    hours: Math.round(eligibleWorkdays.reduce((sum, day) => sum + scheduledMinutesForDate(weeklyHours, day), 0) / 60 * 100) / 100,
  };
}

function shiftMonth(monthKey, offset) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthIndex(monthKey) {
  const [year, month] = String(monthKey || currentMonthKey()).split("-").map(Number);
  if (!year || !month) return 0;
  return year * 12 + month;
}

function employeeMonthHasActivity(employeeId, monthKey) {
  const employee = employeeById(employeeId);
  return (
    Object.prototype.hasOwnProperty.call(employee?.monthlyBalanceOverrides || {}, monthKey) ||
    state.employeeWorkLogs.some((log) => log.employeeId === employeeId && String(log.date || "").startsWith(monthKey)) ||
    (state.employeeHourAdjustments || []).some((adjustment) => adjustment.employeeId === employeeId && String(adjustment.date || "").startsWith(monthKey)) ||
    (state.employeeLateRecords || []).some((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey)) ||
    (state.employeeAbsences || []).some((absence) => absence.employeeId === employeeId && dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(monthKey)))
  );
}

function employeeMonthBalance(employee, monthKey) {
  const calculate = () => {
  if (Object.prototype.hasOwnProperty.call(employee.monthlyBalanceOverrides || {}, monthKey)) {
    return Math.round((parseNumber(employee.monthlyBalanceOverrides[monthKey]) - (state.employeeHourAdjustments || []).filter((item) => item.employeeId === employee.id && String(item.date || "").startsWith(monthKey)).reduce((sum, item) => sum + Number(item.minutes || 0) / 60, 0)) * 100) / 100;
  }
  let completedHours = employeeMonthHours(employee.id, monthKey);
  if (monthKey === currentMonthKey()) {
    const today = currentDateKey();
    const todayHours = state.employeeWorkLogs
      .filter((log) => log.employeeId === employee.id && String(log.date || "") === today)
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    completedHours -= todayHours;
  }
  return Math.round((completedHours - employeeExpectedHoursToDate(employee, monthKey)) * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeMonthBalance", employee.id, monthKey]), calculate) : calculate();
}

function employeeCarryoverBalance(employee, monthKey) {
  const calculate = () => {
  const openingMonth = employee.openingBalanceMonth || shiftMonth(currentMonthKey(), -1);
  const openingBalance = parseNumber(employee.openingHourBalance || 0);
  let total = monthIndex(monthKey) > monthIndex(openingMonth) ? openingBalance : 0;
  const availableMonths = Object.keys(employee.monthlyBalanceOverrides || {});
  if (typeof state !== "undefined") {
    [state.employeeWorkLogs, state.employeeHourAdjustments, state.employeeLateRecords, state.employeeAbsences].forEach((items) => (items || []).forEach((item) => {
      if (item.employeeId === employee.id) availableMonths.push(String(item.date || item.startDate || "").slice(0, 7));
    }));
  }
  const earliest = availableMonths.filter((key) => /^\d{4}-\d{2}$/.test(key)).sort()[0] || openingMonth;
  const startMonth = employee.openingBalanceMonth ? shiftMonth(openingMonth, 1) : earliest;
  for (let offset = monthIndex(startMonth) - monthIndex(monthKey); offset < 0; offset += 1) {
    const key = shiftMonth(monthKey, offset);
    if (!employeeMonthHasActivity(employee.id, key)) continue;
    total += employeeMonthBalance(employee, key);
  }
  return Math.round(total * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeCarryoverBalance", employee.id, monthKey]), calculate) : calculate();
}

function employeeHourBalance(employee, monthKey) {
  const calculate = () => {
  return Math.round((employeeMonthBalance(employee, monthKey) + employeeCarryoverBalance(employee, monthKey)) * 100) / 100;
  };
  return typeof memoizedAdminCalculation === "function"
    ? memoizedAdminCalculation(JSON.stringify(["employeeHourBalance", employee.id, monthKey]), calculate) : calculate();
}

function employeeCarryoverLabel(employee, monthKey) {
  const previousMonth = shiftMonth(monthKey, -1);
  const carryover = employeeCarryoverBalance(employee, monthKey);
  const opening = parseNumber(employee.openingHourBalance || 0);
  const openingMonth = employee.openingBalanceMonth || previousMonth;
  const prefix = opening && monthIndex(monthKey) > monthIndex(openingMonth)
    ? `Ručno unet prenos iz ${monthLabel(openingMonth)}: ${formatHourBalance(opening)} · `
    : "";
  return `${prefix}Ukupan prenos do ${monthLabel(previousMonth)}: ${formatHourBalance(carryover)}`;
}

function formatHourBalance(value) {
  const rounded = Math.round(Number(value || 0) * 100) / 100;
  const formatted = formatHours(rounded);
  if (rounded > 0) return `+${formatted}h`;
  return `${formatted}h`;
}

function balanceClass(value) {
  if (value > 0) return "ok";
  if (value < 0) return "danger";
  return "warn";
}

function hasEmployeeWorkLog(employeeId, date) {
  return state.employeeWorkLogs.some((log) => log.employeeId === employeeId && log.date === date);
}

function readSmallFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.name) { resolve(""); return; }
    if (file.size > 1500000) { reject(new Error("Ugovor je veći od 1,5 MB. Izaberi manji fajl.")); return; }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Ugovor nije pročitan. Izaberi fajl ponovo."));
    reader.readAsDataURL(file);
  });
}

function addMonths(value, months) {
  if (!value || !months) return "";
  const date = parseDate(value);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + Number(months || 0));
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return dateKey(date);
}

function daysBetween(from, to) {
  return Math.ceil((parseDate(to).getTime() - parseDate(from).getTime()) / 86400000);
}

function hoursSince(value) {
  if (!value) return 0;
  return (Date.now() - new Date(value).getTime()) / 36e5;
}

function contractEndDate(client) {
  return addMonths(client.startDate, client.contractMonths);
}

function notifyOnce({ key, scope = "admin", targetId = "", type = "info", title, message }) {
  state.notifications = state.notifications || [];
  state.dismissedNotificationKeys = state.dismissedNotificationKeys || [];
  if (key && state.dismissedNotificationKeys.includes(key)) return;
  if (key && state.notifications.some((notification) => notification.key === key)) return;
  state.notifications.unshift({
    id: key ? `notice-${key}` : crypto.randomUUID(),
    key,
    scope,
    targetId,
    type,
    title,
    message,
    read: false,
    hiddenUntil: "",
    createdAt: new Date().toISOString(),
  });
}

function generateSystemNotifications() {
  const monthKey = selectedMonthKey();
  const today = currentDateKey();
  const employeeTrackingStartDate = "2026-09-01";

  // Dnevni izvestaji su evidencija rada, ne stavka koja trazi reakciju admina.
  state.notifications = (state.notifications || []).filter((notification) => {
    const key = String(notification.key || "");
    if (key.startsWith("employee-report-")) return false;
    if (!key.startsWith("employee-hours-shortage-")) return true;
    const notificationDate = key.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] || "";
    return !notificationDate || (notificationDate >= employeeTrackingStartDate && !["2026-12-24", "2026-12-31"].includes(notificationDate));
  });

  state.clients.forEach((client) => {
    const invoice = monthlyInvoice(client, monthKey);
    if (invoice.invoiceStatus === "Poslat" && invoice.paymentStatus !== "Plaćeno" && invoice.sentAt && hoursSince(invoice.sentAt) >= 8 * 24) {
      notifyOnce({
        key: `invoice-unpaid-${client.id}-${monthKey}`,
        type: "danger",
        title: "Račun nije plaćen",
        message: `${client.name}: račun je poslat pre više od 8 dana, a nije označen kao plaćen.`,
      });
    }

    const endDate = contractEndDate(client);
    if (endDate) {
      const daysLeft = daysBetween(today, endDate);
      if (daysLeft >= 0 && daysLeft <= 30) {
        notifyOnce({
          key: `contract-expiry-${client.id}-${endDate}`,
          type: "warn",
          title: "Ugovor ističe",
          message: `${client.name}: ugovor ističe ${formatDate(endDate)}.`,
        });
      }
    }
  });

  state.leads.forEach((lead) => {
    if (!lead.createdAt || lead.calledAt) return;
    if (hoursSince(lead.createdAt) < clientLeadSlaHours) return;
    const status = lead.status || "Novi";
    if (status !== "Novi") return;
    notifyOnce({
      key: `client-lead-stale-${lead.id}`,
      type: "danger",
      title: "Klijent nije obradio lead",
      message: `${lead.client}: lead ${lead.name} nema promenu statusa duže od 48h.`,
    });
  });

  state.employeeAbsences
    .filter((absence) => absence.status === "Zatraženo")
    .forEach((absence) => {
      const employee = employeeById(absence.employeeId);
      notifyOnce({
        key: `absence-request-${absence.id}`,
        type: "warn",
        title: "Zahtev za odmor",
        message: `${employee?.name || "Zaposleni"} traži ${absence.type} od ${formatDate(absence.startDate)} do ${formatDate(absence.endDate)}.`,
      });
    });

  const yesterdayDate = new Date(`${today}T12:00:00`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, "0")}-${String(yesterdayDate.getDate()).padStart(2, "0")}`;
  const dayOfWeek = yesterdayDate.getDay();
  if (yesterday >= employeeTrackingStartDate && dayOfWeek >= 1 && dayOfWeek <= 5 && isAustrianWorkingDay(yesterday)) {
    (state.employees || [])
      .filter((employee) => employee.status === "Aktivan")
      .forEach((employee) => {
        const hasApprovedAbsence = (state.employeeAbsences || []).some((absence) =>
          absence.employeeId === employee.id
          && absence.status === "Odobreno"
          && absence.startDate <= yesterday
          && absence.endDate >= yesterday
        );
        if (hasApprovedAbsence) return;
        const weeklyHours = Number(employeeWeeklyHoursForMonth(employee, yesterday.slice(0, 7), 0));
        const targetMinutes = scheduledMinutesForDate(weeklyHours, yesterday);
        if (targetMinutes <= 0) return;
        const enteredMinutes = (state.employeeWorkLogs || [])
          .filter((log) => log.employeeId === employee.id && log.date === yesterday)
          .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
        if (enteredMinutes >= targetMinutes) return;
        notifyOnce({
          key: `employee-hours-shortage-${employee.id}-${yesterday}`,
          type: "danger",
          title: "Nedostaju sati",
          message: `${employee.name}: za ${formatDate(yesterday)} upisano je ${enteredMinutes}/${targetMinutes} min. Nedostaje ${targetMinutes - enteredMinutes} min.`,
        });
      });
  }

}

function visibleEmployees() {
  return state.employees.filter((employee) => bySearch(employee) && (employeeStatusFilter === "all" || employee.status === employeeStatusFilter));
}

function selectedEmployee() {
  let employee = state.employees.find((item) => item.id === selectedEmployeeId);
  if (!employee) {
    employee = state.employees[0];
    selectedEmployeeId = employee?.id || "";
  }
  return employee;
}

function selectedEmployeeFilter(item) {
  return !selectedEmployeeId || item.employeeId === selectedEmployeeId;
}

function employeeLeaderName(employee) {
  if (!employee?.leaderId) return "Nema lidera";
  return employeeById(employee.leaderId)?.name || "Lider nije pronađen";
}

function teamUnderLeader(leaderId) {
  return (state.employees || []).filter((employee) => employee.leaderId === leaderId);
}

function setSelectedEmployeeOnForms(employeeId) {
  ["absenceEmployeeSelect", "workEmployeeSelect", "hourDeductionEmployeeSelect", "lateEmployeeSelect", "goalEmployeeSelect", "ratingEmployeeSelect", "recognitionEmployeeSelect", "oneOnOneEmployeeSelect"].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    if (select.form?.dataset.navigationDirty === "true") return;
    select.value = [...select.options].some((option) => option.value === employeeId) ? employeeId : "";
  });
}

function syncAdminWorkClientRequirement() {
  const activitySelect = document.getElementById("workActivitySelect");
  const clientSelect = document.getElementById("workClientSelect");
  if (!activitySelect || !clientSelect) return;
  const activity = (state.employeeActivities || []).find(item => item.id === activitySelect.value);
  const internal = String(activity?.category || "").trim().toLowerCase() === "interno";
  clientSelect.required = !internal;
  clientSelect.disabled = internal;
  const noteInput = document.querySelector('#employeeWorkForm [name="note"]');
  if (noteInput) {
    const required = ["ostalo", "druge aktivnosti"].includes(String(activity?.category || "Ostalo").trim().toLowerCase());
    noteInput.required = required;
    noteInput.placeholder = required ? "Obavezno: ukratko opiši šta si radio/la." : "Opciono: rezultat ili detalj aktivnosti.";
  }
  if (internal) clientSelect.value = "";
}
document.getElementById("workActivitySelect")?.addEventListener("change", syncAdminWorkClientRequirement);

function renderEmployeeOptions() {
  const employees = state.employees || [];
  ["absenceEmployeeSelect", "workEmployeeSelect", "hourDeductionEmployeeSelect", "lateEmployeeSelect", "goalEmployeeSelect", "ratingEmployeeSelect", "recognitionEmployeeSelect", "oneOnOneEmployeeSelect"].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    const selected = select.value || selectedEmployeeId;
    select.innerHTML = employees.length
      ? employees.map((employee) => `<option value="${escapeInvoiceText(employee.id)}">${escapeInvoiceText(employee.name)}</option>`).join("")
      : `<option value="">Nema zaposlenih</option>`;
    if (employees.some((employee) => employee.id === selected)) select.value = selected;
  });
  const activitySelect = document.getElementById("workActivitySelect");
  if (activitySelect) {
    const selected = activitySelect.value;
    const activities = (state.employeeActivities || []).filter((activity) => activity.active !== false);
    activitySelect.innerHTML = activities.length
      ? activities.map((activity) => `<option value="${escapeInvoiceText(activity.id)}">${escapeInvoiceText(workActivityCategoryLabel(activity.category || "Ostalo"))} · ${escapeInvoiceText(activity.name)}</option>`).join("")
      : `<option value="">Admin prvo dodaje aktivnost</option>`;
    if (activities.some((activity) => activity.id === selected)) activitySelect.value = selected;
  }
  const workClientSelect = document.getElementById("workClientSelect");
  if (workClientSelect) {
    const selected = workClientSelect.value;
    const clients = (state.clients || [])
      .filter((client) => client.status === "Aktivan")
      .sort((a, b) => workClientLabel(a).localeCompare(workClientLabel(b)));
    workClientSelect.innerHTML = `<option value="">Izaberi klijenta</option>${clients.map((client) => `<option value="${escapeInvoiceText(client.id)}">${escapeInvoiceText(workClientLabel(client))}</option>`).join("")}`;
    if (clients.some((client) => client.id === selected)) workClientSelect.value = selected;
  }
  syncAdminWorkClientRequirement();
  const leaderSelect = document.getElementById("employeeLeaderSelect");
  if (leaderSelect) {
    const selected = leaderSelect.value;
    const leaders = employees.filter((employee) => employee.isLeader);
    leaderSelect.innerHTML = `<option value="">Nema lidera</option>${leaders.map((employee) => `<option value="${escapeInvoiceText(employee.id)}">${escapeInvoiceText(employee.name)}</option>`).join("")}`;
    if (leaders.some((employee) => employee.id === selected)) leaderSelect.value = selected;
  }
}

function syncRequestedEmployee() {
  const employeeId = new URLSearchParams(location.search).get("employee");
  if (employeeId && (state.employees || []).some((employee) => employee.id === employeeId)) {
    selectedEmployeeId = employeeId;
  }
}

const employeeSelectionIds = new Set(["absenceEmployeeSelect", "workEmployeeSelect", "hourDeductionEmployeeSelect", "lateEmployeeSelect", "goalEmployeeSelect", "ratingEmployeeSelect", "recognitionEmployeeSelect", "oneOnOneEmployeeSelect"]);
document.addEventListener("change", (event) => {
  if (!employeeSelectionIds.has(event.target.id) || !event.target.value) return;
  selectedEmployeeId = event.target.value;
  setSelectedEmployeeOnForms(selectedEmployeeId);
  window.setTimeout(() => window.renderExistingGoalProgressEditor?.(), 0);
});

function renderEmployees() {
  if (!document.getElementById("employees")) return;
  syncRequestedEmployee();
  state.employees = state.employees || [];
  state.employeeAbsences = state.employeeAbsences || [];
  state.employeeWorkLogs = state.employeeWorkLogs || [];
  state.employeeHourAdjustments = state.employeeHourAdjustments || [];
  state.employeeActivities = state.employeeActivities || [];
  state.employeeDocuments = state.employeeDocuments || [];
  state.employeeLateRecords = state.employeeLateRecords || [];
  state.employeeGoals = state.employeeGoals || [];
  state.employeeRatings = state.employeeRatings || [];
  state.employeeRecognitions = state.employeeRecognitions || [];
  state.employeeOneOnOnes = state.employeeOneOnOnes || [];
  state.employeeReports = state.employeeReports || [];
  state.companyPlans = state.companyPlans || [];
  const monthKey = employeeMonthKey();
  const year = Number(monthKey.slice(0, 4));
  const employees = visibleEmployees();
  const totalSalary = employees
    .filter((employee) => (!employee.startDate || employee.startDate.slice(0, 7) <= monthKey) && (!employee.endDate || employee.endDate.slice(0, 7) >= monthKey) && (employee.status === "Aktivan" || employee.endDate))
    .reduce((sum, employee) => sum + Number(window.MarketizoCosts.monthlyValue(employee.salaryByMonth, monthKey) ?? employee.salary ?? 0), 0);
  const totalHourBalance = employees.reduce((sum, employee) => sum + employeeHourBalance(employee, monthKey), 0);
  const vacationReserved = year === Number(currentDateKey().slice(0, 4))
    ? employees.reduce((sum, employee) => sum + employeeVacationSnapshot(employee).reserved, 0)
    : 0;
  const vacationUsed = employees.reduce((sum, employee) => sum + employeeYearAbsenceDays(employee.id, year, "Godišnji odmor"), 0) - vacationReserved;
  const sickDays = employees.reduce((sum, employee) => sum + employeeYearAbsenceDays(employee.id, year, "Bolovanje"), 0);
  if (!employees.some((employee) => employee.id === selectedEmployeeId)) selectedEmployeeId = employees[0]?.id || state.employees[0]?.id || "";
  const employee = selectedEmployee();

  document.getElementById("employeeMonthFilter").value = monthKey;
  setText("employeeTotal", employees.filter((employee) => employee.status === "Aktivan").length);
  setText("employeeSalaryTotal", currency.format(totalSalary));
  setText("employeeHourBalance", formatHourBalance(totalHourBalance));
  setText("employeeVacationUsed", vacationUsed);
  setText("employeeVacationReserved", `${vacationReserved} rezervisano`);
  setText("employeeSickDays", sickDays);
  const workDateInput = document.querySelector('#employeeWorkForm input[name="date"]');
  const absenceStartInput = document.querySelector('#employeeAbsenceForm input[name="startDate"]');
  const absenceEndInput = document.querySelector('#employeeAbsenceForm input[name="endDate"]');
  if (workDateInput && !workDateInput.value) workDateInput.value = currentDateKey();
  if (absenceStartInput && !absenceStartInput.value) absenceStartInput.value = currentDateKey();
  if (absenceEndInput && !absenceEndInput.value) absenceEndInput.value = currentDateKey();
  document.querySelectorAll('#employeeLateForm input[name="date"], #employeeGoalForm input[name="startDate"], #employeeGoalForm input[name="endDate"], #employeeOneOnOneForm input[name="date"], #companyPlanForm input[name="date"]').forEach((input) => {
    if (!input.value) input.value = currentDateKey();
  });

  renderEmployeeOptions();
  setSelectedEmployeeOnForms(employee?.id || "");
  renderEmployeeRows(employees, monthKey, year);
  renderSelectedEmployeeDetail(employee, monthKey, year);
  renderEmployeeAbsenceRequests();
  if (employeePanelNeeded("employeeCalendar")) renderEmployeeCalendar(monthKey, employees);
  if (employeePanelNeeded("employeeWorkRows")) renderEmployeeWorkRows(monthKey);
  if (employeePanelNeeded("employeeActivityList")) renderEmployeeActivities();
  if (employeePanelNeeded("employeeHourDeductionList")) renderEmployeeHourAdjustments();
  renderEmployeeOps(monthKey);
  if (employeePanelNeeded("employeeTeamTimeline")) renderEmployeeTeamTimeline(monthKey);
  updateEmployeeMonthlyPreview();
}

function renderEmployeeRows(employees, monthKey, year) {
  setText("employeeRowsCount", `${employees.length} osoba`);
  document.getElementById("employeeRows").innerHTML = employees.length
    ? employees
        .map((employee) => {
          const hours = employeeMonthHours(employee.id, monthKey);
          const expected = employeeExpectedHours(employee, monthKey);
          const balance = employeeHourBalance(employee, monthKey);
          const lateStatus = employeeLateStatus(employee.id, monthKey);
          const rowClass = employee.id === selectedEmployeeId ? "selected-row" : "";
          return `
          <tr class="${rowClass}" data-select-employee="${escapeInvoiceText(employee.id)}">
            <td><strong>${escapeInvoiceText(employee.name)}</strong><br /><span>${escapeInvoiceText(employee.position || "Pozicija nije uneta")} · ${escapeInvoiceText(employee.email)}</span></td>
            <td>${employee.isLeader ? `<span class="status ok">Lider</span>` : `<span>${employeeLeaderName(employee)}</span>`}</td>
            <td><strong>${formatHours(hours)}h</strong><br /><span>od ${formatHours(expected)}h · ${lateStatus.label}</span></td>
            <td><span class="status ${balanceClass(balance)}">${formatHourBalance(balance)}</span><br /><span>${employeeCarryoverLabel(employee, monthKey)}</span></td>
            <td><span class="status ${employee.status === "Aktivan" ? "ok" : employee.status === "Pauza" ? "warn" : "danger"}">${escapeInvoiceText(employee.status || "Aktivan")}</span></td>
            <td>
              <button class="edit-button" data-edit-employee="${escapeInvoiceText(employee.id)}" type="button" title="Izmeni">✎</button>
              <button class="edit-button danger-action" data-delete-employee="${escapeInvoiceText(employee.id)}" type="button" title="Obriši">×</button>
            </td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="6">Nema zaposlenih za izabrani filter.</td></tr>`;
  bindEmployeeRowActions();
}

function renderSelectedEmployeeDetail(employee, monthKey, year) {
  const panel = document.getElementById("leaderAssignmentPanel");
  if (!employee) {
    setText("selectedEmployeeName", "Nema zaposlenih");
    setText("selectedEmployeePosition", "-");
    setText("selectedEmployeeStart", "-");
    setText("selectedEmployeeSalary", currency.format(0));
    setText("selectedEmployeeWeekly", "0h");
    setText("selectedEmployeeLeader", "-");
    setText("selectedEmployeeTeamCount", "0");
    setSelectedEmployeeOnForms("");
    if (panel) panel.hidden = true;
    document.getElementById("selectedEmployeeAbsenceList").innerHTML = `<div class="empty-state">Dodaj prvog zaposlenog.</div>`;
    return;
  }
  const team = teamUnderLeader(employee.id);
  const lateStatus = employeeLateStatus(employee.id, monthKey);
  setText("selectedEmployeeName", employee.name);
  setText("selectedEmployeePosition", employee.position || "Pozicija nije uneta");
  setText("selectedEmployeeStart", formatDate(employee.startDate));
  setText("selectedEmployeeSalary", currency.format(Number(window.MarketizoCosts.monthlyValue(employee.salaryByMonth, monthKey) ?? employee.salary ?? 0)));
  setText("selectedEmployeeWeekly", `${formatHours(employeeWeeklyHoursForMonth(employee, monthKey))}h`);
  setText("selectedEmployeeLeader", employee.isLeader ? "Lider" : employeeLeaderName(employee));
  setText("selectedEmployeeTeamCount", `${team.length} osoba`);
  renderSelectedEmployeeAbsenceList(employee.id, year);
  renderLeaderAssignment(employee);
  const absenceList = document.getElementById("selectedEmployeeAbsenceList");
  if (absenceList) {
    absenceList.insertAdjacentHTML(
      "afterbegin",
      `<div class="setup-item alert-item ${lateStatus.className}">
        <strong>${lateStatus.count}</strong>
        <span>Kašnjenja ovaj mesec<br />${lateStatus.label}</span>
      </div>`
    );
  }
}

function renderSelectedEmployeeAbsenceList(employeeId, year) {
  const giftUsed = employeeYearAbsenceDays(employeeId, year, "Poklon dan");
  const sickDays = employeeYearAbsenceDays(employeeId, year, "Bolovanje");
  const employee = employeeById(employeeId);
  const currentYear = Number(currentDateKey().slice(0, 4));
  const vacation = employeeVacationSnapshot(employee, year === currentYear ? currentDateKey() : `${year}-12-31`);
  const recentAbsences = (state.employeeAbsences || [])
    .filter((absence) => absence.employeeId === employeeId)
    .sort((a, b) => new Date(b.startDate) - new Date(a.startDate))
    .slice(0, 4);
  document.getElementById("selectedEmployeeAbsenceList").innerHTML = `
    <div class="setup-item">
      <strong>${formatVacationDays(vacation.used)}</strong>
      <span>Godišnji iskorišćen · ${formatVacationDays(vacation.reserved)} dana rezervisano<br />${formatVacationDays(vacation.left)} dana raspoloživo · stečeno ${formatVacationDays(vacation.earned)}</span>
    </div>
    <div class="setup-item">
      <strong>${giftUsed}</strong>
      <span>Poklon dan · ${Math.max(Number(employee?.giftDays ?? 1) - giftUsed, 0)} preostalo</span>
    </div>
    <div class="setup-item">
      <strong>${sickDays}</strong>
      <span>Bolovanje u godini</span>
    </div>
    ${
      recentAbsences.length
        ? recentAbsences
            .map(
              (absence) => `
              <div class="setup-item alert-item ${absence.type === "Bolovanje" ? "danger" : "warn"}">
                <strong>${workdayKeysBetween(absence.startDate, absence.endDate).length}</strong>
                <span>${escapeInvoiceText(absence.type)} · ${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}<br />${escapeInvoiceText(absence.status || "")} ${absence.note ? `· ${escapeInvoiceText(absence.note)}` : ""}${absence.type === "Slobodno za prekovremene sate" && window.MarketizoCompTime?.total(state, absence.id) ? `<br /><small>Skinuto iz salda: ${window.MarketizoCompTime.total(state, absence.id)} min</small>` : ""}</span>
              </div>`
            )
            .join("")
        : `<div class="empty-state">Nema skorijih odsustava.</div>`
    }`;
}

function renderLeaderAssignment(employee) {
  const panel = document.getElementById("leaderAssignmentPanel");
  if (!panel) return;
  panel.hidden = !employee?.isLeader;
  if (!employee?.isLeader) return;
  const available = (state.employees || []).filter((item) => item.id !== employee.id);
  const assigned = available.filter((item) => item.leaderId === employee.id).length;
  setText("leaderAssignmentCount", `${assigned} osoba`);
  document.getElementById("leaderAssignmentList").innerHTML = available.length
    ? available
        .map((item) => {
          const isAssigned = item.leaderId === employee.id;
          return `
          <div class="setup-item leader-assignment-row">
            <strong>${isAssigned ? "✓" : "+"}</strong>
            <span>${escapeInvoiceText(item.name)}<br />${escapeInvoiceText(item.position || "Pozicija nije uneta")} ${item.leaderId && !isAssigned ? `· trenutno: ${employeeLeaderName(item)}` : ""}</span>
            <button class="secondary-button" data-assign-leader="${escapeInvoiceText(employee.id)}" data-employee-id="${escapeInvoiceText(item.id)}" type="button">${isAssigned ? "Ukloni" : "Dodaj"}</button>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema drugih zaposlenih za dodelu.</div>`;
  document.querySelectorAll("[data-assign-leader]").forEach((button) => {
    button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

      const member = employeeById(button.dataset.employeeId);
      if (!member) return;
      member.leaderId = member.leaderId === button.dataset.assignLeader ? "" : button.dataset.assignLeader;
      if (!(await confirmAdminSave(_confirmedBefore))) return;
      renderAll();
    });
  });
}

function bindEmployeeRowActions() {
  document.querySelectorAll("[data-select-employee]").forEach((row) => {
    row.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      selectedEmployeeId = row.dataset.selectEmployee;
      hideEmployeeProfileForm();
      renderAll();
    });
  });
  document.querySelectorAll("[data-edit-employee]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      selectedEmployeeId = button.dataset.editEmployee;
      showEmployeeProfileForm(employeeById(selectedEmployeeId));
      renderAll();
    });
  });
  document.querySelectorAll("[data-delete-employee]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteEmployee(button.dataset.deleteEmployee);
    });
  });
}

function showEmployeeProfileForm(employee = null) {
  const panel = document.getElementById("employeeProfilePanel");
  const form = document.getElementById("employeeForm");
  if (!panel || !form) return;
  if (panel.parentElement !== document.body) document.body.appendChild(panel);
  panel.classList.add("employee-editor-modal");
  panel.hidden = false;
  document.body.classList.add("employee-editor-open");
  const deleteButton = document.getElementById("deleteSelectedEmployeeBtn");
  const modalHead = panel.querySelector(".compact-head");
  if (deleteButton && modalHead) {
    modalHead.appendChild(deleteButton);
    deleteButton.hidden = !employee;
  }
  renderEmployeeOptions();
  if (employee) {
    setText("employeeProfileMode", "Izmena");
    form.elements.id.value = employee.id;
    form.elements.name.value = employee.name || "";
    ensureEmployeePositionOption(form.elements.position, employee.position);
    form.elements.position.value = employee.position || "";
    form.elements.email.value = employee.email || "";
    form.elements.password.value = "";
    form.elements.password.required = false;
    form.elements.password.placeholder = "Ostavi prazno da zadržiš lozinku";
    form.elements.compensationMonth.value = currentMonthKey();
    form.elements.costWeeklyHours.value = window.MarketizoCosts.terms(employee, currentDateKey()).weeklyHours;
    form.elements.startDate.value = employee.startDate || "";
    form.elements.salary.value = Number(employee.salary || 0);
    form.elements.weeklyHours.value = parseNumber(employee.weeklyHours ?? 38.5);
    form.elements.openingHourBalance.value = parseNumber(employee.openingHourBalance || 0);
    form.elements.openingBalanceMonth.value = employee.openingBalanceMonth || shiftMonth(currentMonthKey(), -1);
    form.elements.isLeader.checked = Boolean(employee.isLeader);
    if (form.elements.isOperationalAdmin) form.elements.isOperationalAdmin.checked = Boolean(employee.isOperationalAdmin);
    form.elements.leaderId.value = employee.leaderId || "";
    form.elements.vacationDays.value = Number(employee.vacationDays ?? 25);
    form.elements.openingVacationUsed.value = parseNumber(employee.openingVacationUsed || 0);
    form.elements.giftDays.value = Number(employee.giftDays ?? 1);
    form.elements.status.value = employee.status || "Aktivan";
  } else {
    setText("employeeProfileMode", "Novi zaposleni");
    form.reset();
    form.elements.id.value = "";
    form.elements.password.value = "";
    form.elements.password.required = true;
    form.elements.password.placeholder = "Lozinka za novog zaposlenog";
    form.elements.compensationMonth.value = currentMonthKey();
    form.elements.costWeeklyHours.value = 38.5;
    form.elements.weeklyHours.value = 38.5;
    form.elements.openingHourBalance.value = 0;
    form.elements.openingBalanceMonth.value = shiftMonth(currentMonthKey(), -1);
    form.elements.isLeader.checked = false;
    if (form.elements.isOperationalAdmin) form.elements.isOperationalAdmin.checked = false;
    form.elements.leaderId.value = "";
    form.elements.vacationDays.value = 25;
    form.elements.openingVacationUsed.value = 0;
    form.elements.giftDays.value = 1;
    form.elements.status.value = "Aktivan";
    form.elements.startDate.value = currentDateKey();
  }
  if (form.elements.reportingMode) form.elements.reportingMode.value = employee?.reportingMode === "on_demand" ? "on_demand" : "scheduled";
  setEmployeePositions(form.elements.position, employee?.position || "");
  updateEmployeeMonthlyPreview();
  form.querySelector('input[name="name"]')?.focus();
}

function updateEmployeeMonthlyPreview() {
  const form = document.getElementById("employeeForm");
  const preview = document.getElementById("weeklyHoursMonthlyPreview");
  if (!form || !preview) return;
  const monthKey = employeeMonthKey();
  const estimate = employeeMonthlyHoursPreview(form.elements.weeklyHours?.value || 38.5, monthKey, form.elements.startDate?.value || "");
  preview.textContent = `Mesečno: ${formatHours(estimate.hours)}h za ${estimate.days} radnih dana u ${monthLabel(monthKey)}`;
}

function hideEmployeeProfileForm() {
  const panel = document.getElementById("employeeProfilePanel");
  if (panel) {
    panel.hidden = true;
    panel.classList.remove("employee-editor-modal");
  }
  document.body.classList.remove("employee-editor-open");
}

async function deleteEmployee(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const employee = employeeById(id);
  if (!employee) return;
  if (!confirm(`Obrisati zaposlenog: ${employee.name}?`)) return;
  state.employees = state.employees.filter((item) => item.id !== id);
  state.employees.forEach((item) => {
    if (item.leaderId === id) item.leaderId = "";
  });
  state.employeeAbsences = (state.employeeAbsences || []).filter((item) => item.employeeId !== id);
  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((item) => item.employeeId !== id);
  state.employeeLateRecords = (state.employeeLateRecords || []).filter((item) => item.employeeId !== id);
  state.employeeGoals = (state.employeeGoals || []).filter((item) => item.employeeId !== id);
  state.employeeRatings = (state.employeeRatings || []).filter((item) => item.employeeId !== id);
  state.employeeRecognitions = (state.employeeRecognitions || []).filter((item) => item.employeeId !== id);
  state.employeeOneOnOnes = (state.employeeOneOnOnes || []).filter((item) => item.employeeId !== id);
  state.employeeReports = (state.employeeReports || []).filter((item) => item.employeeId !== id && item.recipientId !== id);
  state.notifications = (state.notifications || []).filter((item) => item.targetId !== id);
  selectedEmployeeId = state.employees[0]?.id || "";
  hideEmployeeProfileForm();
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
}

function renderEmployeeWorkRows(monthKey) {
  const personFilter = document.getElementById("employeeWorkPersonFilter");
  if (personFilter) {
    const selectedValue = employeeWorkPersonFilter;
    personFilter.innerHTML = `<option value="all">Svi zaposleni</option>${state.employees
      .map((employee) => `<option value="${escapeInvoiceText(employee.id)}">${escapeInvoiceText(employee.name)}</option>`)
      .join("")}`;
    personFilter.value = state.employees.some((employee) => employee.id === selectedValue) ? selectedValue : "all";
    employeeWorkPersonFilter = personFilter.value;
  }
  const clientFilter = document.getElementById("employeeWorkClientFilter");
  if (clientFilter) {
    const selectedValue = employeeWorkClientFilter;
    clientFilter.innerHTML = `<option value="all">Svi klijenti</option>${state.clients
      .filter((client) => client.status === "Aktivan")
      .slice()
      .sort((a, b) => workClientLabel(a).localeCompare(workClientLabel(b)))
      .map((client) => `<option value="${escapeInvoiceText(client.id)}">${escapeInvoiceText(workClientLabel(client))}</option>`)
      .join("")}`;
    clientFilter.value = state.clients.some((client) => client.id === selectedValue && client.status === "Aktivan") ? selectedValue : "all";
    employeeWorkClientFilter = clientFilter.value;
  }
  const workMonth = employeeWorkMonthFilter || monthKey;
  const monthInput = document.getElementById("employeeWorkMonthFilter");
  if (monthInput) monthInput.value = workMonth;
  const filteredLogs = state.employeeWorkLogs
    .filter((log) => String(log.date || "").startsWith(workMonth))
    .filter((log) => employeeWorkPersonFilter === "all" || log.employeeId === employeeWorkPersonFilter)
    .filter((log) => {
      if (employeeWorkClientFilter === "all") return true;
      const selectedClient = state.clients.find((client) => client.id === employeeWorkClientFilter);
      return log.clientId === employeeWorkClientFilter || (selectedClient && log.clientName === selectedClient.name);
    })
    .filter((log) => {
      const employee = employeeById(log.employeeId);
      return employee && bySearch({ ...log, employee: employee.name });
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const filterKey = JSON.stringify([workMonth, employeeWorkPersonFilter, employeeWorkClientFilter, searchTerm]);
  if (employeeWorkPageFilter !== filterKey) { employeeWorkPageFilter = filterKey; employeeWorkPage = 0; }
  const page = workLogPageSlice(filteredLogs, employeeWorkPage);
  employeeWorkPage = page.page;
  const rows = page.rows.map((log) => {
      const employee = employeeById(log.employeeId);
      return `
      <tr>
        <td>${formatDate(log.date)}</td>
        <td>${escapeInvoiceText(employee?.name || "Obrisan zaposleni")}</td>
        <td>${window.MarketizoCosts.minutes(log)} min<br /><span>${formatHours(log.hours || 0)}h</span></td>
        <td><strong>${escapeInvoiceText(log.activityName || "Rad")}</strong>${log.note ? `<br /><span>${escapeInvoiceText(log.note)}</span>` : ""}</td>
        <td>${escapeInvoiceText(workLogClientLabel(log))}</td>
        <td><strong>+</strong> ${escapeInvoiceText(log.positive || "-")}<br /><strong>-</strong> ${escapeInvoiceText(log.negative || "-")}</td>
        <td><span class="status ok">${log.locked === false ? "Otključano" : "Zaključano"}</span><br /><button class="edit-button" data-edit-work-log="${escapeInvoiceText(log.id)}" type="button">Izmeni</button> <button class="edit-button danger-action" data-delete-work-log="${escapeInvoiceText(log.id)}" type="button">Obriši</button></td>
      </tr>`;
    });
  setText("employeeWorkRowsCount", `${page.total} unosa`);
  document.getElementById("employeeWorkRows").innerHTML = rows.join("") || `<tr><td colspan="7">Nema unetih sati za izabrani mesec i zaposlenog.</td></tr>`;
  let pager = document.getElementById("employeeWorkPager");
  if (!pager) {
    pager = document.createElement("nav"); pager.id = "employeeWorkPager"; pager.className = "work-log-pagination";
    pager.setAttribute("aria-label", "Stranice unosa rada");
    const table = document.getElementById("employeeWorkRows").closest("table");
    (table.parentElement.tagName === "DIV" ? table.parentElement : table).after(pager);
  }
  pager.innerHTML = `<button type="button" class="secondary-button" data-work-page="-1" ${page.page === 0 ? "disabled" : ""}>← Prethodna</button><span>Prikaz ${page.from}–${page.to} od ${page.total}</span><button type="button" class="secondary-button" data-work-page="1" ${page.page + 1 >= page.pages ? "disabled" : ""}>Sledeća →</button>`;
  pager.querySelectorAll("[data-work-page]").forEach(button => button.addEventListener("click", () => { employeeWorkPage += Number(button.dataset.workPage); renderEmployeeWorkRows(monthKey); }));
  document.querySelectorAll("[data-edit-work-log]").forEach((button) => button.addEventListener("click", () => openWorkLogEditor(button.dataset.editWorkLog)));
  document.querySelectorAll("[data-delete-work-log]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const log = state.employeeWorkLogs.find((item) => item.id === button.dataset.deleteWorkLog);
    if (!log || !confirm(`Obrisati unos od ${formatDate(log.date)} (${log.activityName || "Rad"})?`)) return;
    state.employeeWorkLogs = state.employeeWorkLogs.filter((item) => item.id !== log.id);
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Obrisano", "Pogrešan unos vremena je uklonjen.", "ok");
  }));
}

function openWorkLogEditor(id) {
  const log = (state.employeeWorkLogs || []).find((item) => item.id === id);
  if (!log) return;
  let dialog = document.getElementById("workLogEditorDialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "workLogEditorDialog";
    dialog.className = "work-log-editor-dialog";
    document.body.append(dialog);
  }
  const activityOptions = (state.employeeActivities || []).filter((item) => item.active !== false)
    .map((item) => `<option value="${escapeInvoiceText(item.id)}" ${item.id === log.activityId ? "selected" : ""}>${escapeInvoiceText(workActivityCategoryLabel(item.category || "Ostalo"))} · ${escapeInvoiceText(item.name)}</option>`).join("");
  const clientOptions = (state.clients || []).filter((item) => item.status === "Aktivan")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => `<option value="${escapeInvoiceText(item.id)}" ${item.id === log.clientId ? "selected" : ""}>${escapeInvoiceText(item.name)}</option>`).join("");
  dialog.innerHTML = `<form method="dialog" class="work-log-editor-form">
    <div class="panel-head"><div><p class="eyebrow">Evidencija rada</p><h2>Izmeni unos</h2></div><button class="icon-button" value="cancel" type="submit">×</button></div>
    <label>Datum<input name="date" type="date" value="${log.date}" required /></label>
    <label>Minuta<input name="minutes" type="number" min="1" value="${window.MarketizoCosts.minutes(log)}" required /></label>
    <label>Aktivnost<select name="activityId" required>${activityOptions}</select></label>
    <label>Klijent<select name="clientId"><option value="">Bez klijenta</option>${clientOptions}</select></label>
    <label class="wide">Napomena<textarea name="note" rows="3">${escapeInvoiceText(log.note || "")}</textarea></label>
    <div class="dialog-actions wide"><button class="secondary-button" value="cancel" type="submit">Otkaži</button><button class="primary-button" value="save" type="submit">Sačuvaj izmenu</button></div>
  </form>`;
  dialog.addEventListener("close", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    if (dialog.returnValue !== "save") return;
    const form = dialog.querySelector("form");
    const data = new FormData(form);
    const activity = (state.employeeActivities || []).find((item) => item.id === data.get("activityId"));
    const client = (state.clients || []).find((item) => item.id === data.get("clientId"));
    const normalizedActivityName = String(log.activityName || "").trim().toLowerCase();
    const isAggregate = normalizedActivityName.includes("migracija") || normalizedActivityName.includes("prenos stvarnog");
    if (!client && !isAggregate) {
      alert("Izaberi klijenta za ovu aktivnost.");
      openWorkLogEditor(id);
      return;
    }
    const minutes = Math.max(1, parseNumber(data.get("minutes"), 1));
    Object.assign(log, {
      date: String(data.get("date") || log.date), minutes,
      hours: Math.round((minutes / 60) * 10000) / 10000,
      activityId: activity?.id || log.activityId,
      activityName: activity?.name || log.activityName,
      activityCategory: activity?.category || log.activityCategory || "Ostalo",
      clientId: client?.id || "", clientName: client?.name || "",
      note: String(data.get("note") || ""), updatedAt: new Date().toISOString(),
    });
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Sačuvano", "Unos sati je izmenjen i odmah je vidljiv zaposlenom.", "ok");
  }, { once: true });
  dialog.showModal();
}

function renderEmployeeActivities() {
  const target = document.getElementById("employeeActivityList");
  if (!target) return;
  const activities = state.employeeActivities || [];
  const categoryChoices = [...new Set([
    "SMM", "Scenario", "Sastanci", "Snimatelji", "Sales tim", "Editori", "Media Buying", "Interno", "Ostalo",
    ...(state.employeeActivityCategories || []),
    ...activities.map((activity) => activity.category),
  ].filter(Boolean))];
  target.innerHTML = activities.length
    ? activities.map((activity) => `<div class="setup-item activity-category-row"><strong>${escapeInvoiceText(activity.name)}</strong><label class="activity-category-control"><span>Kategorija</span><select data-activity-category="${escapeInvoiceText(activity.id)}" aria-label="Kategorija za ${escapeInvoiceText(activity.name)}">${categoryChoices.map((category) => `<option value="${escapeInvoiceText(category)}" ${category === (activity.category || "Ostalo") ? "selected" : ""}>${escapeInvoiceText(workActivityCategoryLabel(category))}</option>`).join("")}</select></label><button class="edit-button danger-action" data-delete-activity="${escapeInvoiceText(activity.id)}" type="button">Obriši</button></div>`).join("")
    : `<div class="empty-state">Dodaj prvu aktivnost koju zaposleni mogu da izaberu.</div>`;
  target.querySelectorAll("[data-activity-category]").forEach((select) => select.addEventListener("change", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const activity = activities.find((item) => item.id === select.dataset.activityCategory);
    const category = String(select.value || "").trim();
    if (!activity || !category || activity.category === category) return;
    activity.category = category;
    state.employeeActivityCategoryMap = state.employeeActivityCategoryMap || {};
    state.employeeActivityCategoryMap[activity.name] = category;
    if (!state.employeeActivityCategories?.includes(category)) {
      state.employeeActivityCategories = [...(state.employeeActivityCategories || []), category];
    }
    (state.employeeWorkLogs || []).forEach((log) => {
      if (log.activityId === activity.id) log.activityCategory = category;
    });
    (state.employeeReports || []).forEach((report) => {
      if (report.activityId === activity.id) report.activityCategory = category;
    });
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Sačuvano", `${activity.name} je premeštena u kategoriju ${category}.`, "ok");
  }));
  target.querySelectorAll("[data-delete-activity]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    if (!confirm("Obrisati aktivnost iz ponuđene liste? Stari unosi ostaju sačuvani.")) return;
    state.employeeActivities = state.employeeActivities.filter((item) => item.id !== button.dataset.deleteActivity);
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
  }));
}

function renderEmployeeAbsenceRequests() {
  const requests = state.employeeAbsences
    .filter((absence) => absence.status === "Zatraženo")
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  setText("employeeAbsenceRequestCount", `${requests.length} zahteva`);
  const target = document.getElementById("employeeAbsenceRequestRows");
  if (!target) return;
  target.innerHTML = requests.length
    ? requests
        .map((absence) => {
          const employee = employeeById(absence.employeeId);
          return `
          <tr>
            <td><strong>${escapeInvoiceText(employee?.name || "Zaposleni")}</strong></td>
            <td>${escapeInvoiceText(absence.type)}</td>
            <td>${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}</td>
            <td>${escapeInvoiceText(absence.note || "")}</td>
            <td><div class="absence-request-actions"><button class="secondary-button approve-absence" data-absence-id="${escapeInvoiceText(absence.id)}" type="button">Prihvati</button><button class="secondary-button danger-action reject-absence" data-absence-id="${escapeInvoiceText(absence.id)}" type="button">Odbij</button></div></td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="5">Nema zahteva za odmor.</td></tr>`;
  document.querySelectorAll(".approve-absence").forEach((button) => {
    button.addEventListener("click", () => approveAbsence(button.dataset.absenceId));
  });
  document.querySelectorAll(".reject-absence").forEach((button) => {
    button.addEventListener("click", () => rejectAbsence(button.dataset.absenceId));
  });
}

function renderEmployeeOps(monthKey) {
  const profile = /\/employee-profile(?:\.html)?$/.test(location.pathname);
  if (employeePanelNeeded("employeeLateRows")) renderEmployeeLateRows(monthKey);
  if (profile || employeePanelNeeded("employeeGoalRows") || employeePanelNeeded("employeePerformanceRows")) renderEmployeeGoalRows();
  if (employeePanelNeeded("employeeOneOnOneRows")) renderEmployeeOneOnOneRows();
  if (employeePanelNeeded("companyPlanList")) renderCompanyPlanList();
  if (employeePanelNeeded("employeeReportRows")) renderEmployeeReportRows(monthKey);
}

function renderEmployeeLateRows(monthKey) {
  const rows = (state.employeeLateRecords || [])
    .filter((record) => String(record.date || "").startsWith(monthKey))
    .filter(selectedEmployeeFilter)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 8);
  const target = document.getElementById("employeeLateRows");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows
        .map((record) => {
          const employee = employeeById(record.employeeId);
          const penalty = Math.max(15, Number(record.penaltyMinutes || record.minutes || 0));
          return `
          <div class="setup-item alert-item warn">
            <strong>${record.minutes}m</strong>
            <span>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${formatDate(record.date)}<br />Odbija se ${penalty} min · ${record.acknowledgedAt ? "potvrđeno" : "čeka potvrdu"}${record.reason ? ` · ${escapeInvoiceText(record.reason)}` : ""}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema kašnjenja u ovom mesecu.</div>`;
}

async function renderProfileClientRatings(employeeId) {
  const target = document.getElementById("employeeClientRatings");
  if (!target) return;
  try {
    const response = await fetch("/api/kpi?action=admin", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("KPI prijava je potrebna.");
    const data = await response.json();
    if (document.getElementById("employeeClientRatings") !== target) return;
    const rows = (data.responses || []).filter((item) => (item.team || []).some((person) => person.employeeId === employeeId));
    const assigned = (data.assignments || []).flatMap((assignment) => (assignment.roles || []).filter((person) => person.employeeId === employeeId).map((person) => ({ clientId: assignment.clientId, role: person.role })));
    const assignmentHtml = assigned.length ? `<div class="history-record"><strong>Klijenti u timu (${new Set(assigned.map((item) => item.clientId)).size})</strong><span>${assigned.map((item) => `${escapeInvoiceText(data.clients?.find((client) => client.id === item.clientId)?.name || "Klijent")} · ${escapeInvoiceText(item.role || "Uloga")}`).join("<br />")}</span></div>` : '<div class="empty-state">Za ovog zaposlenog još nije sačuvana raspodela klijenata u KPI timu.</div>';
    const allPersonal = [];
    rows.forEach((item) => (item.questions || []).forEach((question) => { const value = Number(item.answers?.[question.id]); if (question.type === "rating" && question.targetEmployeeId === employeeId && value >= 1 && value <= 5) allPersonal.push(value); }));
    const summaryScore = document.getElementById("employeeClientScore");
    if (summaryScore) summaryScore.textContent = allPersonal.length ? `${(allPersonal.reduce((a, b) => a + b, 0) / allPersonal.length).toFixed(1).replace(".", ",")}/5` : "Bez ocene";
    if (!rows.length) { target.innerHTML = assignmentHtml + '<div class="empty-state">Još nema ocena klijenata za ovog zaposlenog.</div>'; return; }
    const score = (values) => values.length ? `${(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1).replace(".", ",")}/5` : "Bez ocene";
    target.innerHTML = assignmentHtml + rows.sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt))).map((item) => {
      const personal = [], team = [];
      (item.questions || []).forEach((question) => {
        if (question.type !== "rating") return;
        const value = Number(item.answers?.[question.id]);
        if (!(value >= 1 && value <= 5)) return;
        if (question.target === "team") team.push(value);
        else if (question.targetEmployeeId === employeeId) personal.push(value);
      });
      return `<div class="history-record"><strong>${escapeInvoiceText(item.clientName || "Klijent")} · ${escapeInvoiceText(item.month || "")}</strong><span>Lična ocena: ${score(personal)} · Ocena tima: ${score(team)}</span></div>`;
    }).join("");
  } catch (_) {
    if (document.getElementById("employeeClientRatings") === target) { const summaryScore = document.getElementById("employeeClientScore"); if (summaryScore) summaryScore.textContent = "Prijava potrebna"; target.innerHTML = '<div class="empty-state">Za ocene klijenata prijavi se u <a href="/kpi.html">KPI i ocene klijenata</a>, pa se vrati na ovu karticu i osveži stranicu.</div>'; }
  }
}

function renderEmployeePerformanceOverview() {
  const target = document.getElementById("employeePerformanceRows");
  if (!target) return;
  const month = document.getElementById("employeeMonthFilter")?.value || currentMonthKey();
  const isEmployeeProfilePage = location.pathname.endsWith("/employee-profile") || location.pathname.endsWith("/employee-profile.html");
  const profileSelect = document.getElementById("employeeProfileFilter");
  const urlEmployeeId = new URLSearchParams(location.search).get("employee");
  if (isEmployeeProfilePage && urlEmployeeId && (state.employees || []).some((item) => item.id === urlEmployeeId)) selectedEmployeeId = urlEmployeeId;
  const availableEmployees = (state.employees || []).filter((employee) => employee.status !== "Arhiviran");
  if (profileSelect) {
    profileSelect.innerHTML = `${isEmployeeProfilePage ? "" : `<option value="all">Svi zaposleni</option>`}${availableEmployees.map((employee) => `<option value="${escapeInvoiceText(employee.id)}">${escapeInvoiceText(employee.name)}</option>`).join("")}`;
    profileSelect.value = isEmployeeProfilePage ? selectedEmployeeId : employeeOverviewFilter;
    if (!profileSelect.dataset.bound) {
      profileSelect.dataset.bound = "true";
      profileSelect.addEventListener("change", () => {
        if (/\/employee-profile(?:\.html)?$/.test(location.pathname)) {
          selectedEmployeeId = profileSelect.value;
          setSelectedEmployeeOnForms(selectedEmployeeId);
          history.replaceState({}, "", `/employee-profile?employee=${selectedEmployeeId}`);
        } else {
          employeeOverviewFilter = profileSelect.value;
          if (employeeOverviewFilter !== "all") selectedEmployeeId = employeeOverviewFilter;
        }
        renderAll();
      });
    }
  }
  const employees = isEmployeeProfilePage
    ? availableEmployees.filter((employee) => employee.id === selectedEmployeeId).slice(0, 1)
    : employeeOverviewFilter === "all" ? availableEmployees : availableEmployees.filter((employee) => employee.id === employeeOverviewFilter);
  target.innerHTML = employees.length
    ? employees.map((employee) => {
        const ratings = (state.employeeRatings || [])
          .filter((item) => item.employeeId === employee.id)
          .sort((a, b) => String(b.month).localeCompare(String(a.month)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        const monthlyRatings = ratings.filter((item) => item.month === month);
        const score = monthlyRatings.length
          ? monthlyRatings.reduce((sum, item) => sum + Number(item.score || 0), 0) / monthlyRatings.length
          : null;
        const goals = (state.employeeGoals || []).filter((item) => item.employeeId === employee.id && item.status !== "Završeno");
        const progress = goals.length
          ? Math.round(goals.reduce((sum, item) => sum + Number(item.progress || 0), 0) / goals.length)
          : null;
        const recognitions = (state.employeeRecognitions || [])
          .filter((item) => item.employeeId === employee.id)
          .sort((a, b) => String(b.month).localeCompare(String(a.month)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        const recognition = recognitions[0];
        const history = ratings.length
          ? ratings.map((item) => `${item.month}: ${Number(item.score || 0).toLocaleString("sr-RS")}/5 · ${escapeInvoiceText(item.source || "Ocena")}${item.reviewer ? ` · ${escapeInvoiceText(item.reviewer)}` : ""}`).join("<br />")
          : "Nema ranijih ocena.";
        const recognitionHistory = recognitions.length
          ? recognitions.map((item) => `${item.month}: ${escapeInvoiceText(item.type)} · ${item.author || "Admin"}<br />${escapeInvoiceText(item.text || item.message || "Bez poruke")}`).join("<hr />")
          : "Nema pohvala ili fokusa.";
        return `<tr class="performance-employee-row ${employee.id === selectedEmployeeId ? "selected-row" : ""}" data-performance-employee="${escapeInvoiceText(employee.id)}" tabindex="0" role="button" aria-label="Otvori dosije za ${escapeInvoiceText(employee.name)}">
          <td><strong>${escapeInvoiceText(employee.name)}</strong><br /><span class="muted">${escapeInvoiceText(employee.position || "Zaposleni")}</span><br /><a class="employee-profile-inline-link" href="/employee-profile?employee=${encodeURIComponent(employee.id)}">Otvori ličnu kartu →</a></td>
          <td><strong>${score === null ? "Bez ocene" : `${score.toFixed(1).replace(".", ",")}/5`}</strong><br /><span class="muted">${monthlyRatings.length} ${monthlyRatings.length === 1 ? "ocena" : "ocena"} za mesec</span></td>
          <td><strong>${progress === null ? "Nema aktivnog cilja" : `${progress}%`}</strong><br /><span class="muted">${goals.length} aktivnih ciljeva</span></td>
          <td>${recognition ? `<strong>${escapeInvoiceText(recognition.type)}</strong><br /><span class="muted">${escapeInvoiceText(recognition.text || recognition.message || "Bez poruke")}</span><details><summary class="history-link">Sve poruke (${recognitions.length})</summary><div class="employee-rating-history">${recognitionHistory}</div></details>` : `<span class="muted">Nema poruke</span>`}</td>
          <td><details><summary class="secondary-button compact-button">Istorija ocena (${ratings.length})</summary><div class="employee-rating-history">${history}</div></details></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="5"><div class="empty-state">Nema zaposlenih za prikaz.</div></td></tr>`;
  const profileTarget = document.getElementById("employeeCompleteHistory");
  if (profileTarget) profileTarget.hidden = !isEmployeeProfilePage;
  const employee = employees[0];
  if (profileTarget && employee && isEmployeeProfilePage) {
    const ratings = (state.employeeRatings || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.month).localeCompare(String(a.month)));
    const goals = (state.employeeGoals || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)));
    const recognitions = (state.employeeRecognitions || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.month).localeCompare(String(a.month)));
    const absences = (state.employeeAbsences || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
    const workLogs = (state.employeeWorkLogs || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const lateRecords = (state.employeeLateRecords || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const notes = state.employeeInternalNotes || {};
    const oneOnOnes = (state.employeeOneOnOnes || []).filter((item) => item.employeeId === employee.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const monthRatings = ratings.filter((item) => item.month === month);
    const previousMonthDate = new Date(`${month}-01T12:00:00`);
    previousMonthDate.setMonth(previousMonthDate.getMonth() - 1);
    const previousMonth = `${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth() + 1).padStart(2, "0")}`;
    const previousRatings = ratings.filter((item) => item.month === previousMonth);
    const average = (items) => items.length ? items.reduce((sum, item) => sum + Number(item.score || 0), 0) / items.length : null;
    const currentScore = average(monthRatings);
    const previousScore = average(previousRatings);
    const monthLogs = workLogs.filter((item) => String(item.date || "").startsWith(month));
    const accountedHours = employeeMonthHours(employee.id, month);
    const expectedHours = employeeExpectedHoursToDate(employee, month);
    const balance = employeeHourBalance(employee, month);
    const activeGoals = goals.filter((item) => item.status !== "Završeno");
    const goalProgress = activeGoals.length ? Math.round(activeGoals.reduce((sum, item) => sum + Number(item.progress || 0), 0) / activeGoals.length) : 0;
    const alerts = [
      !monthRatings.length ? "Mesečna ocena nije uneta." : "",
      !monthLogs.length ? "Nema unetih sati za izabrani mesec." : "",
      activeGoals.some((item) => item.endDate && new Date(`${item.endDate}T23:59:59`) < new Date()) ? "Postoji cilj kome je istekao rok." : "",
      balance < -8 ? `Saldo sati je ${formatHourBalance(balance)}.` : "",
    ].filter(Boolean);
    const trendMonths = [...new Set(ratings.map((item) => item.month))].sort().slice(-6);
    const trend = trendMonths.map((key) => ({ key, value: average(ratings.filter((item) => item.month === key)) }));
    const list = (items, empty, render) => items.length ? items.map(render).join("") : `<div class="empty-state">${empty}</div>`;
    profileTarget.innerHTML = `
      <section class="employee-profile-hero">
        <div><p class="eyebrow">Dosije zaposlenog</p><h2>${escapeInvoiceText(employee.name)}</h2><p>${escapeInvoiceText(employee.position || "Zaposleni")} · ${escapeInvoiceText(employee.status || "Aktivan")}</p></div>
        <div class="profile-header-actions"><label>Mesec<input id="employeeProfileMonth" type="month" value="${month}" /></label><div class="profile-quick-actions"><a class="secondary-button" href="/employees-ratings?employee=${escapeInvoiceText(employee.id)}">Dodaj ocenu</a><a class="secondary-button" href="/employees-goals?employee=${escapeInvoiceText(employee.id)}">Dodaj cilj</a><a class="secondary-button" href="/employees-recognitions?employee=${escapeInvoiceText(employee.id)}">Dodaj pohvalu</a></div></div>
      </section>
      <nav class="employee-profile-tabs" aria-label="Sekcije dosijea"><button data-profile-tab="summary" type="button">Sažetak</button><button data-profile-tab="performance" type="button">Učinak</button><button data-profile-tab="clients" type="button">Klijenti i ocene</button><button data-profile-tab="meetings" type="button">1:1</button><button data-profile-tab="time" type="button">Sati</button><button data-profile-tab="absence" type="button">Odsustva</button><button data-profile-tab="admin" type="button">Admin beleške</button></nav>
      <section class="employee-summary-grid profile-panel" data-profile-panel="summary">
        <article><span>Ocena</span><strong>${currentScore === null ? "Bez ocene" : `${currentScore.toFixed(1).replace(".", ",")}/5`}</strong><small>${previousScore === null || currentScore === null ? "Nema poređenja" : `${currentScore >= previousScore ? "Rast" : "Pad"} ${Math.abs(currentScore - previousScore).toFixed(1).replace(".", ",")} prema prošlom mesecu`}</small></article>
        <article><span>Sati</span><strong>${formatHours(accountedHours)}h</strong><small>od ${formatHours(expectedHours)}h do danas</small></article>
        <article><span>Saldo</span><strong>${formatHourBalance(balance)}</strong><small>ukupno sa prenosom</small></article>
        <article><span>Ciljevi</span><strong>${goalProgress}%</strong><div class="profile-progress-track" aria-label="Napredak ciljeva ${goalProgress}%"><span style="width:${Math.max(0, Math.min(100, goalProgress))}%"></span></div><small>${activeGoals.length} ${activeGoals.length === 1 ? "aktivan cilj" : "aktivnih ciljeva"}</small></article>
      </section>
        <section class="employee-summary-grid profile-panel" data-profile-panel="summary"><article><span>Ocena klijenata</span><strong id="employeeClientScore">Učitavam...</strong><small>lična ocena iz KPI upitnika</small></article><article><span>Poslednji 1:1</span><strong>${oneOnOnes.length ? formatDate(oneOnOnes[0].date) : "Nije održan"}</strong><small>${oneOnOnes.length} ${oneOnOnes.length === 1 ? "sastanak" : "sastanaka"} u dosijeu</small></article><article><span>U toku</span><strong>${activeGoals.length} ${activeGoals.length === 1 ? "cilj" : "ciljeva"}</strong><small>${activeGoals[0]?.endDate ? `Sledeći rok ${formatDate(activeGoals[0].endDate)}` : "Bez roka"}</small></article><article><span>U timu od</span><strong>${employee.startDate ? formatDate(employee.startDate) : "—"}</strong><small>${escapeInvoiceText(employee.position || "Zaposleni")}</small></article></section>
      <section class="employee-alerts profile-panel ${alerts.length ? "has-alerts" : "all-clear"}" data-profile-panel="summary"><div><p class="eyebrow">Pažnja</p><h3>${alerts.length ? "Potrebna reakcija" : "Sve je uredno"}</h3></div>${alerts.length ? `<ul>${alerts.map((item) => `<li>${item}</li>`).join("")}</ul>` : `<p>Nema aktivnih upozorenja za izabrani mesec.</p>`}</section>
      <section class="employee-history-section employee-trend profile-panel" data-profile-panel="summary"><div class="panel-head"><div><p class="eyebrow">Trend</p><h3>Ocene poslednjih 6 meseci</h3></div></div><div class="score-trend">${trend.length ? trend.map((item) => `<div><span style="height:${Math.max(8, Number(item.value || 0) * 20)}%"></span><strong>${item.value?.toFixed(1).replace(".", ",")}</strong><small>${item.key.slice(5)}</small></div>`).join("") : `<div class="empty-state">Nema dovoljno ocena za grafikon.</div>`}</div></section>
      <section class="employee-history-section profile-panel" data-profile-panel="performance"><div class="panel-head"><div><p class="eyebrow">Ocene</p><h3>Istorija ocena</h3></div><span>${ratings.length} unosa</span></div>${list(ratings, "Nema ocena.", (item) => `<div class="history-record"><strong>${item.score}/5 · ${item.month}</strong><span>${escapeInvoiceText(item.source || "Ocena")}${item.reviewer ? ` · ${escapeInvoiceText(item.reviewer)}` : ""}<br />${escapeInvoiceText(item.note || "Bez komentara")}</span></div>`)}</section>
      <section class="employee-history-section profile-panel" data-profile-panel="performance"><div class="panel-head"><div><p class="eyebrow">Razvoj</p><h3>Ciljevi</h3></div><span>${goals.length} ciljeva</span></div>${list(goals, "Nema ciljeva.", (item) => `<div class="history-record"><strong>${item.progress || 0}% · ${escapeInvoiceText(item.status || "U toku")}</strong><span>${escapeInvoiceText(item.title)}<br />${escapeInvoiceText(item.target || "")} · rok ${formatDate(item.endDate)}</span></div>`)}</section>
      <section class="employee-history-section profile-panel" data-profile-panel="performance"><div class="panel-head"><div><p class="eyebrow">Motivacija</p><h3>Pohvale i fokus</h3></div><span>${recognitions.length} poruka</span></div>${list(recognitions, "Nema pohvala ili fokusa.", (item) => `<div class="history-record"><strong>${escapeInvoiceText(item.type)} · ${item.month}</strong><span>${item.author || "Admin"}<br />${escapeInvoiceText(item.text || item.message || "Bez poruke")}</span></div>`)}</section>
      <section class="employee-history-section profile-panel profile-panel-wide" data-profile-panel="clients"><div class="panel-head"><div><p class="eyebrow">Povratne informacije</p><h3>Ocene klijenata i timova</h3></div></div><div id="employeeClientRatings" class="employee-client-ratings">Učitavam ocene...</div></section>
      <section class="employee-history-section profile-panel profile-panel-wide" data-profile-panel="meetings"><div class="panel-head"><div><p class="eyebrow">Razgovori</p><h3>1:1 sastanci</h3></div><a class="secondary-button" href="/employees-recognitions?employee=${encodeURIComponent(employee.id)}">Dodaj 1:1</a></div>${list(oneOnOnes, "Nema 1:1 beleški.", (item) => `<details class="history-record"><summary><strong>${escapeInvoiceText(item.title || "1:1 sastanak")} · ${formatDate(item.date)}</strong></summary><p class="one-on-one-profile-note">${escapeInvoiceText(item.note || "Bez beleške").replace(/\n/g, "<br />")}</p></details>`)}</section>
      <section class="employee-history-section profile-panel profile-panel-wide" data-profile-panel="time"><div class="panel-head"><div><p class="eyebrow">Evidencija</p><h3>Sati i aktivnosti za ${month}</h3></div><span>${monthLogs.length} unosa</span></div>${list(monthLogs.slice(0, 20), "Nema upisanih aktivnosti za izabrani mesec.", (item) => `<div class="history-record"><strong>${formatDate(item.date)} · ${item.minutes || Math.round(Number(item.hours || 0) * 60)} min</strong><span>${escapeInvoiceText(item.activityName || "Rad")}${item.clientName ? ` · ${escapeInvoiceText(item.clientName)}` : ""}<br />${escapeInvoiceText(item.note || "Bez napomene")}</span></div>`)}</section>
      <section class="employee-history-section profile-panel" data-profile-panel="absence"><div class="panel-head"><div><p class="eyebrow">Odsustva</p><h3>Odmori i bolovanja</h3></div><span>${absences.length} unosa</span></div>${list(absences, "Nema odsustava.", (item) => `<div class="history-record"><strong>${escapeInvoiceText(item.type)}</strong><span>${formatDate(item.startDate)} – ${formatDate(item.endDate)} · ${escapeInvoiceText(item.status || "Upisano")}<br />${escapeInvoiceText(item.note || "")}</span></div>`)}</section>
      <section class="employee-history-section profile-panel" data-profile-panel="absence"><div class="panel-head"><div><p class="eyebrow">Kašnjenja</p><h3>Evidencija</h3></div><span>${lateRecords.length} unosa</span></div>${list(lateRecords, "Nema kašnjenja.", (item) => `<div class="history-record"><strong>${formatDate(item.date)} · ${item.minutes} min</strong><span>${escapeInvoiceText(item.reason || "Bez napomene")}</span></div>`)}</section>
      <section class="employee-history-section employee-internal-note profile-panel profile-panel-wide" data-profile-panel="admin"><div class="panel-head"><div><p class="eyebrow">Samo za vlasnike</p><h3>Interna napomena</h3></div><span>nije vidljivo zaposlenom</span></div><textarea id="employeeInternalNote" rows="5" placeholder="Interna zapažanja o zaposlenom...">${notes[employee.id] || ""}</textarea><button class="primary-button" id="saveEmployeeInternalNote" type="button">Sačuvaj napomenu</button></section>`;
    const activateProfileTab = () => {
      profileTarget.querySelectorAll("[data-profile-panel]").forEach((panel) => panel.hidden = panel.dataset.profilePanel !== employeeProfileTab);
      profileTarget.querySelectorAll("[data-profile-tab]").forEach((button) => button.classList.toggle("active", button.dataset.profileTab === employeeProfileTab));
      if (["summary", "clients"].includes(employeeProfileTab) && !profileTarget.dataset.ratingsRequested) { profileTarget.dataset.ratingsRequested = "true"; renderProfileClientRatings(employee.id); }
    };
    profileTarget.querySelectorAll("[data-profile-tab]").forEach((button) => button.addEventListener("click", () => {
      employeeProfileTab = button.dataset.profileTab;
      activateProfileTab();
    }));
    document.getElementById("employeeProfileMonth")?.addEventListener("change", (event) => {
      employeeMonthFilter = event.target.value || currentMonthKey();
      const globalMonth = document.getElementById("employeeMonthFilter");
      if (globalMonth) globalMonth.value = employeeMonthFilter;
      renderAll();
    });
    activateProfileTab();
    document.getElementById("saveEmployeeInternalNote")?.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

      state.employeeInternalNotes = state.employeeInternalNotes || {};
      state.employeeInternalNotes[employee.id] = document.getElementById("employeeInternalNote")?.value.trim() || "";
      if (!(await confirmAdminSave(_confirmedBefore))) return;
      showToast("Sačuvano", "Interna napomena je sačuvana samo za admina.", "ok");
    });
  }
  target.querySelectorAll("[data-performance-employee]").forEach((row) => {
    const nameCell = row.querySelector("td");
    if (nameCell && !nameCell.querySelector(".employee-row-edit")) {
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "employee-row-edit";
      editButton.setAttribute("aria-label", `Izmeni ${employeeById(row.dataset.performanceEmployee)?.name || "zaposlenog"}`);
      editButton.title = "Izmeni zaposlenog";
      editButton.innerHTML = "&#9998;";
      editButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        selectedEmployeeId = row.dataset.performanceEmployee;
        setSelectedEmployeeOnForms(selectedEmployeeId);
        showEmployeeProfileForm(employeeById(selectedEmployeeId));
      });
      nameCell.classList.add("employee-name-cell");
      nameCell.append(editButton);
    }
    const openEmployee = () => {
      if (!isEmployeeProfilePage && window.navigateAdminRoute?.(`/employee-profile?employee=${row.dataset.performanceEmployee}`)) return;
      selectedEmployeeId = row.dataset.performanceEmployee;
      setSelectedEmployeeOnForms(selectedEmployeeId);
      renderAll();
      if (isEmployeeProfilePage) {
        history.replaceState({}, "", `/employee-profile?employee=${selectedEmployeeId}`);
        document.getElementById("employeeCompleteHistory")?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const destination = `/employee-profile?employee=${selectedEmployeeId}`;
        if (!window.navigateAdminRoute?.(destination)) location.href = destination;
      }
    };
    row.addEventListener("click", (event) => {
      if (event.target.closest("details, summary, button, a")) return;
      openEmployee();
    });
    row.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openEmployee();
    });
  });
}

function renderEmployeeGoalRows() {
  renderEmployeePerformanceOverview();
  const selectedEmployee = employeeById(selectedEmployeeId);
  const rows = (state.employeeGoals || [])
    .filter(selectedEmployeeFilter)
    .sort((a, b) => new Date(b.endDate) - new Date(a.endDate))
    .slice(0, 8);
  const target = document.getElementById("employeeGoalRows");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows
        .map((goal) => {
          const employee = employeeById(goal.employeeId);
          const daysLeft = Math.ceil((new Date(`${goal.endDate}T23:59:59`) - new Date()) / 86400000);
          const isLate = goal.status !== "Završeno" && daysLeft < 0;
          const isNear = goal.status !== "Završeno" && daysLeft >= 0 && daysLeft <= 7;
          const status = isLate || goal.status === "Rizik" ? "danger" : goal.status === "Završeno" ? "ok" : "warn";
          const deadline = goal.status === "Završeno"
            ? `Završeno ${formatDate(goal.completedDate)}`
            : isLate ? `Kasni ${Math.abs(daysLeft)} dana` : isNear ? `Rok za ${daysLeft} dana` : `Rok ${formatDate(goal.endDate)}`;
          return `
          <div class="setup-item alert-item ${status}" data-admin-goal-id="${escapeInvoiceText(goal.id)}">
            <strong>${goal.progress || 0}%</strong>
            <span>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${escapeInvoiceText(goal.category || "Razvoj")} · ${escapeInvoiceText(goal.title)}<br />${escapeInvoiceText(goal.target || "")} · ${deadline}</span>
            <div class="admin-goal-progress"><input type="range" min="0" max="100" step="5" value="${goal.progress || 0}" aria-label="Napredak za ${escapeInvoiceText(goal.title)}" /><output>${goal.progress || 0}%</output><button type="button">Sačuvaj napredak</button></div>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">${selectedEmployee ? `${escapeInvoiceText(selectedEmployee.name)} trenutno nema unetih ciljeva.` : "Nema ciljeva."}</div>`;

  target.querySelectorAll("[data-admin-goal-id]").forEach((row) => {
    const slider = row.querySelector('input[type="range"]');
    const output = row.querySelector("output");
    slider.addEventListener("input", () => output.value = `${slider.value}%`);
    row.querySelector("button").addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

      const goal = (state.employeeGoals || []).find((item) => item.id === row.dataset.adminGoalId);
      if (!goal) return;
      goal.progress = Number(slider.value);
      if (goal.progress >= 100) {
        goal.status = "Završeno";
        goal.completedDate = goal.completedDate || currentDateKey();
      } else if (goal.status === "Završeno") {
        goal.status = "U toku";
        goal.completedDate = "";
      }
      if (!(await confirmAdminSave(_confirmedBefore))) return;
      renderAll();
      showToast("Napredak sačuvan", `${employeeById(goal.employeeId)?.name || "Zaposleni"}: ${goal.progress}%`, "ok");
    });
  });

  const ratingTarget = document.getElementById("employeeRatingRows");
  if (!ratingTarget) return;
  const ratings = (state.employeeRatings || [])
    .filter(selectedEmployeeFilter)
    .sort((a, b) => String(b.month).localeCompare(String(a.month)))
    .slice(0, 12);
  ratingTarget.innerHTML = ratings.length
    ? ratings.map((rating) => `<div class="setup-item rating-row"><strong>${rating.score}/5</strong><span>${rating.month} · ${escapeInvoiceText(rating.source)}${rating.reviewer ? ` · ${escapeInvoiceText(rating.reviewer)}` : ""}<br />${escapeInvoiceText(rating.note || "Bez komentara")}</span></div>`).join("")
    : `<div class="empty-state">${selectedEmployee ? `${escapeInvoiceText(selectedEmployee.name)} trenutno nema mesečnih ocena.` : "Nema mesečnih ocena."}</div>`;

  const recognitionTarget = document.getElementById("employeeRecognitionRows");
  if (!recognitionTarget) return;
  const recognitions = (state.employeeRecognitions || [])
    .filter(selectedEmployeeFilter)
    .sort((a, b) => String(b.month).localeCompare(String(a.month)))
    .slice(0, 10);
  recognitionTarget.innerHTML = recognitions.length
    ? recognitions.map((item) => `<div class="setup-item recognition-row ${item.type === "Pohvala" ? "ok" : "warn"}"><strong>${item.type === "Pohvala" ? "+" : "→"}</strong><span>${item.month} · ${escapeInvoiceText(item.type)} · ${item.author || "Admin"}<br />${escapeInvoiceText(item.text || item.message || "Bez poruke")}</span></div>`).join("")
    : `<div class="empty-state">${selectedEmployee ? `${escapeInvoiceText(selectedEmployee.name)} trenutno nema unetih pohvala ili fokusa.` : "Nema unetih pohvala ili fokusa."}</div>`;
}

document.getElementById("employeeRatingForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const form = _confirmedTarget;
  const data = Object.fromEntries(new FormData(form));
  selectedEmployeeId = data.employeeId;
  state.employeeRatings = state.employeeRatings || [];
  addConfirmedRecord(state.employeeRatings, {
    id: confirmedFormRecordId(_confirmedTarget),
    employeeId: data.employeeId,
    month: data.month,
    source: data.source,
    reviewer: data.reviewer.trim(),
    score: Number(data.score),
    note: data.note.trim(),
    createdAt: new Date().toISOString(),
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  form.reset();
  form.elements.month.value = currentMonthKey();
  setSelectedEmployeeOnForms(selectedEmployeeId);
  renderAll();
});

document.getElementById("employeeRecognitionForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const form = _confirmedTarget;
  const data = Object.fromEntries(new FormData(form));
  selectedEmployeeId = data.employeeId;
  state.employeeRecognitions = state.employeeRecognitions || [];
  const recognition = {
    id: confirmedFormRecordId(_confirmedTarget),
    employeeId: data.employeeId,
    month: data.month,
    type: data.type,
    author: data.author.trim() || "Admin",
    text: data.text.trim(),
    createdAt: new Date().toISOString(),
  };
  addConfirmedRecord(state.employeeRecognitions, recognition);
  notifyOnce({
    key: `recognition-created-${recognition.id}`,
    scope: "employee",
    targetId: recognition.employeeId,
    type: recognition.type === "Pohvala" ? "ok" : "info",
    title: recognition.type === "Pohvala" ? "Dobio/la si pohvalu" : "Novi razvojni fokus",
    message: `${recognition.text} - ${recognition.author}`,
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  form.reset();
  form.elements.month.value = currentMonthKey();
  setSelectedEmployeeOnForms(selectedEmployeeId);
  renderAll();
});

function setupEmployeeAdminSections() {
  const monthFilter = document.getElementById("employeeMonthFilter");
  const root = monthFilter?.closest(".view");
  if (!root || root.dataset.sectionsReady) return;
  root.dataset.sectionsReady = "true";
  root.dataset.employeeSection = "overview";
  const simpleLabels = { admin: "Početna", clients: "Klijenti", employees: "Tim", calendar: "Kalendar", reports: "Računi i naplata" };
  document.querySelectorAll(".sidebar .nav-item[data-view]").forEach((item) => {
    if (simpleLabels[item.dataset.view]) item.textContent = simpleLabels[item.dataset.view];
  });
  const employeeTitle = document.getElementById("pageTitle");
  if (employeeTitle) employeeTitle.textContent = "Tim";
  const mainNav = document.querySelector('.sidebar .nav-item[data-view="employees"]');

  const sections = [
    ["overview", "Tim"],
    ["entries", "Unosi rada"],
    ["leave", "Odmori i kalendar"],
    ["meetings", "1:1 sastanci"],
    ["performance", "Učinak i ciljevi"],
    ["activities", "Aktivnosti"],
    ["settings", "Podešavanja"],
  ];
  const sectionRoutes = {
    overview: "employees-overview.html",
    entries: "employees-hours.html",
    leave: "employees-absences.html",
    meetings: "employees-recognitions.html",
    performance: "employees-ratings.html",
    activities: "employees-goals.html",
    settings: "employees-settings.html",
  };
  const validSections = new Set(Object.keys(sectionRoutes));

  const classifyPanel = (panel) => {
    const heading = [...panel.querySelectorAll("h2, h3")].map((item) => item.textContent.trim().toLowerCase()).join(" ");
    const text = panel.textContent.toLowerCase();
    const result = new Set();
    if (/dodaj sate|sati zaposlenih|uneti sati|evidencija sati|radni sati/.test(heading)) result.add("entries");
    if (/dodaj kašnjenje/.test(heading)) result.add("entries");
    if (/dodaj odsustvo/.test(heading)) result.add("entries");
    if (/odmori za odobrenje|datumi, plan firme i odsustva tima|ko je na odmoru|odsustva po danima|lista odsustava/.test(heading)) result.add("leave");
    if (/beleške sa sastanka|1:1/.test(heading)) result.add("meetings");
    if (/učinak zaposlenog|mesečna ocena|pohvala ili fokus|motivacij|cilj zaposlenog|ciljevi razvoja|napredak|datumi i ciljevi za tim/.test(heading)) result.add("performance");
    if (/aktivnosti zaposlenih/.test(heading) || /admin definiše ponuđene aktivnosti/.test(text)) result.add("activities");
    if (/dodaj zaposlenog|izmeni zaposlenog|dokumenti|pristup|podešavanj/.test(heading) || panel.classList.contains("employee-detail-panel")) result.add("settings");
    if (result.size > 1) result.delete("overview");
    if (panel.classList.contains("employee-detail-panel")) result.add("overview");
    if (!result.size) result.add("overview");
    return [...result];
  };

  root.querySelectorAll(".panel").forEach((panel) => {
    panel.dataset.employeeSections = classifyPanel(panel).join(" ");
  });

  // Glavna navigacija ostaje kratka. Sve informacije o jednoj osobi
  // otvaraju se iz njenog dosijea, umesto kroz dodatni bočni podmeni.
  // Elementi postoje samo interno da ostatak rutiranja ostane kompatibilan.
  const mobileNav = document.createElement("nav");
  const sideNav = document.createElement("div");

  const activate = (section, options = {}) => {
    if (!validSections.has(section)) section = "overview";
    root.dataset.employeeSection = section;
    root.querySelectorAll(".panel[data-employee-sections]").forEach((panel) => {
      panel.classList.toggle("employee-section-hidden", !panel.dataset.employeeSections.split(" ").includes(section));
    });
    document.querySelectorAll("[data-employee-admin-section]").forEach((button) => button.classList.toggle("active", button.dataset.employeeAdminSection === section));
    root.querySelectorAll(".employee-action-grid").forEach((grid) => grid.classList.toggle("employee-grid-empty", !grid.querySelector(".panel:not(.employee-section-hidden)")));
    root.querySelectorAll(".employee-section-heading").forEach((heading) => heading.classList.toggle("employee-section-hidden", section !== "performance"));
    const sectionLabel = sections.find(([key]) => key === section)?.[1] || "Pregled";
    const pageTitle = document.querySelector(".main .topbar h1");
    if (pageTitle) pageTitle.textContent = section === "overview" ? "Zaposleni" : sectionLabel;
    if (location.hash.startsWith("#employees")) history.replaceState(null, "", `#employees/${section}`);
    if (options.scroll !== false) root.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  window.activateEmployeeAdminSection = activate;

  document.querySelectorAll("[data-employee-admin-section]").forEach((button) => {
    button.addEventListener("click", () => {
      const section = button.dataset.employeeAdminSection;
      const route = sectionRoutes[section];
      if (route && !location.pathname.endsWith(route)) {
        location.href = route;
        return;
      }
      if (mainNav && !mainNav.classList.contains("active")) mainNav.click();
      activate(section);
    });
  });
  const currentFile = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
  const routedSection = Object.entries(sectionRoutes).find(([, route]) => route.replace(/\.html$/, "") === currentFile)?.[0];
  if (routedSection) {
    document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
    root.classList.add("active");
    document.querySelectorAll(".sidebar .nav-item").forEach((item) => item.classList.toggle("active", item === mainNav));
  }
  const requestedSection = routedSection || (location.hash.startsWith("#employees/") ? location.hash.split("/")[1] : "overview");
  const legacySections = { hours: "entries", absences: "leave", ratings: "performance", recognitions: "meetings", goals: "activities", development: "performance" };
  const initialSection = legacySections[requestedSection] || requestedSection;
  activate(sections.some(([key]) => key === initialSection) ? initialSection : "overview");

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#employees/")) return;
    const nextSection = location.hash.split("/")[1];
    activate(validSections.has(nextSection) ? nextSection : "overview");
  });
}

setupEmployeeAdminSections();

function normalizeVisibleLayouts() {
  document.querySelectorAll(".view.active .admin-layout").forEach((layout) => {
    const visiblePanels = [...layout.children].filter((panel) => {
      const style = getComputedStyle(panel);
      return !panel.hidden && style.display !== "none" && style.visibility !== "hidden";
    });
    layout.classList.toggle("single-visible", visiblePanels.length === 1);
  });
}

window.addEventListener("hashchange", () => setTimeout(normalizeVisibleLayouts, 0));
window.addEventListener("load", () => setTimeout(normalizeVisibleLayouts, 150));
let adminLayoutFramePending = false;
new MutationObserver(() => {
  if (adminLayoutFramePending) return;
  adminLayoutFramePending = true;
  requestAnimationFrame(() => { adminLayoutFramePending = false; normalizeVisibleLayouts(); });
}).observe(document.body, {
  childList: true,
  subtree: true
});

function buildStructuredSidebar() {
  const sidebar = document.querySelector(".sidebar");
  const teamButton = sidebar?.querySelector('.nav-item[data-view="employees"]');
  if (!sidebar || !teamButton || sidebar.querySelector(".team-navigation")) return;

  const labels = {
    admin: "Početna",
    clients: "Klijenti",
    employees: "Tim",
    calendar: "Kalendar",
    reports: "Računi i naplata"
  };
  sidebar.querySelectorAll(".nav-item[data-view]").forEach((item) => {
    if (labels[item.dataset.view]) item.textContent = labels[item.dataset.view];
  });

  const teamPages = [
    ["Pregled tima", "employees-overview.html", "overview"],
    ["Lične karte zaposlenih", "/employee-profile", "profile"],
    ["Odmori i kalendar", "employees-absences.html", "leave"],
    ["1:1 sastanci", "employees-recognitions.html", "meetings"],
    ["Učinak i ciljevi", "employees-ratings.html", "performance"],
    ["Aktivnosti", "employees-goals.html", "activities"]
  ];
  const navigation = document.createElement("nav");
  navigation.className = "team-navigation";
  navigation.setAttribute("aria-label", "Sekcije tima");
  navigation.innerHTML = `<span class="sidebar-section-label">Upravljanje timom</span>${teamPages
    .map(([label, href, section]) => `<a class="team-navigation-link" data-team-section="${section}" href="${href}">${escapeInvoiceText(label)}</a>`)
    .join("")}`;
  teamButton.insertAdjacentElement("afterend", navigation);

  const workEntryNavigation = document.createElement("nav");
  workEntryNavigation.className = "work-entry-navigation";
  workEntryNavigation.setAttribute("aria-label", "Unosi rada");
  workEntryNavigation.innerHTML = `
    <span class="work-entry-navigation-title">Unosi rada</span>
    <a class="work-entry-navigation-link" data-work-entry-link="history" href="employees-hours.html#work/history">Sati zaposlenih</a>
    <a class="work-entry-navigation-link" data-work-entry-link="absence" href="employees-hours.html#work/absence">Dodaj odsustvo</a>
    <a class="work-entry-navigation-link" data-work-entry-link="hours" href="employees-hours.html#work/hours">Dodaj sate</a>
    <a class="work-entry-navigation-link" data-work-entry-link="late" href="employees-hours.html#work/late">Dodaj kašnjenje</a>
  `;
  navigation.insertAdjacentElement("afterend", workEntryNavigation);
  const analyticsLink = document.createElement("a");
  analyticsLink.className = "nav-item analytics-nav";
  analyticsLink.style.cssText = "display:flex;align-items:center;text-decoration:none";
  analyticsLink.href = "work-analytics.html";
  analyticsLink.textContent = "Analitika";
  const mainNavigation = teamButton.parentElement;
  mainNavigation.insertBefore(analyticsLink, mainNavigation.querySelector('.nav-item[data-view="calendar"]'));

  const syncActiveLink = () => {
    const current = location.hash || "#admin";
    const isWorkEntriesPage = /\/employees-hours(?:\.html)?\/?$/.test(location.pathname);
    const currentFile = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
    const fileSections = {
      "employees-overview": "overview",
      "employee-profile": "profile",
      "employees-absences": "leave",
      "employees-recognitions": "meetings",
      "employees-ratings": "performance",
      "employees-goals": "activities",
      "employees-settings": "settings",
    };
    const currentTeamSection = fileSections[currentFile] || (current.startsWith("#employees/") ? current.split("/")[1] : "");
    navigation.querySelectorAll("a").forEach((link) => {
      link.classList.toggle("active", link.dataset.teamSection === currentTeamSection ||
        (current === "#employees" && link.dataset.teamSection === "overview"));
    });
    const workSection = location.hash.startsWith("#work/") ? location.hash.split("/")[1] : "hours";
    workEntryNavigation.classList.toggle("active", isWorkEntriesPage || current === "#employees/entries");
    workEntryNavigation.querySelectorAll("[data-work-entry-link]").forEach((link) => {
      link.classList.toggle("active", isWorkEntriesPage && link.dataset.workEntryLink === workSection);
    });
  };
  window.addEventListener("hashchange", syncActiveLink);
  syncActiveLink();
}

buildStructuredSidebar();

function setupWorkEntrySubsections() {
  if (!/\/employees-hours(?:\.html)?\/?$/.test(location.pathname)) return;
  const root = document.getElementById("employees");
  if (!root || root.dataset.workEntrySectionsReady) return;
  root.dataset.workEntrySectionsReady = "true";
  const sections = {
    history: { elementId: "employeeWorkRows", label: "Sati zaposlenih" },
    absence: { formId: "employeeAbsenceForm", label: "Dodaj odsustvo" },
    hours: { formId: "employeeWorkForm", label: "Dodaj sate" },
    late: { formId: "employeeLateForm", label: "Dodaj kašnjenje" },
  };

  Object.entries(sections).forEach(([key, config]) => {
    const panel = document.getElementById(config.formId || config.elementId)?.closest(".panel");
    if (panel) panel.dataset.workEntrySubsection = key;
  });
  root.querySelectorAll('.panel[data-employee-sections~="entries"]:not([data-work-entry-subsection])').forEach((panel) => {
    panel.dataset.workEntrySubsection = "other";
  });

  const activate = (requestedSection) => {
    const section = sections[requestedSection] ? requestedSection : "hours";
    root.dataset.workEntrySubsection = section;
    root.querySelectorAll("[data-work-entry-subsection]").forEach((panel) => {
      panel.classList.toggle("work-entry-subsection-hidden", panel.dataset.workEntrySubsection !== section);
    });
    root.querySelectorAll(".employee-action-grid").forEach((grid) => {
      const hasVisiblePanel = [...grid.querySelectorAll(":scope > .panel")].some((panel) =>
        !panel.classList.contains("employee-section-hidden") && !panel.classList.contains("work-entry-subsection-hidden"));
      grid.classList.toggle("work-entry-grid-empty", !hasVisiblePanel);
    });
    const pageTitle = document.querySelector(".main .topbar h1");
    if (pageTitle) pageTitle.textContent = sections[section].label;
    if (!location.hash.startsWith("#work/")) history.replaceState(null, "", `#work/${section}`);
  };

  const pageTitle = document.querySelector(".main .topbar h1");
  if (pageTitle) {
    new MutationObserver(() => {
      if (!/\/employees-hours(?:\.html)?\/?$/.test(location.pathname)) return;
      const section = root.dataset.workEntrySubsection || "hours";
      const expectedTitle = sections[section]?.label || sections.hours.label;
      if (pageTitle.textContent.trim() !== expectedTitle) pageTitle.textContent = expectedTitle;
    }).observe(pageTitle, { childList: true, characterData: true, subtree: true });
  }

  window.activateWorkEntrySubsection = activate;
  activate(location.hash.startsWith("#work/") ? location.hash.split("/")[1] : "hours");
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#work/")) activate(location.hash.split("/")[1]);
  });
}

setupWorkEntrySubsections();

function setupClientCostAnalysis() {
  const sidebar = document.querySelector(".sidebar .main-nav, .sidebar nav");
  const main = document.querySelector(".main");
  if (!sidebar || !main || document.getElementById("clientCosts")) return;

  const button = sidebar.querySelector(".client-cost-nav") || document.createElement("button");
  button.className = "nav-item client-cost-nav";
  button.type = "button";
  button.textContent = "Trošak klijenata";
  const financeButton = [...sidebar.querySelectorAll(".nav-item")].find((item) => /Finansije|Računi/.test(item.textContent));
  sidebar.insertBefore(button, financeButton?.closest(".finance-nav-menu") || financeButton || null);

  const view = document.createElement("section");
  view.className = "view client-cost-view";
  view.id = "clientCosts";
  view.innerHTML = `
    <section class="panel client-cost-filters">
      <div class="panel-head"><div><p class="eyebrow">Filter</p><h2>Period i tim</h2></div><button class="secondary-button" id="clientCostReset" type="button">Reset</button></div>
      <div class="client-cost-presets"><button type="button" data-cost-period="day">Danas</button><button type="button" data-cost-period="week">Ova nedelja</button><button type="button" data-cost-period="month" class="active">Ovaj mesec</button></div>
      <div class="client-cost-filter-grid">
        <label>Od datuma<input id="clientCostFrom" type="date" /></label>
        <label>Do datuma<input id="clientCostTo" type="date" /></label>
        <label>Klijent<select id="clientCostClient"><option value="">Svi klijenti</option></select></label>
        <div class="client-cost-employee-picker"><label>Zaposleni <small>izaberi jednog ili više</small><input id="clientCostEmployeeSearch" type="search" placeholder="Pretraži zaposlene..." /></label><div class="client-cost-picker-actions"><button id="clientCostSelectAll" type="button">Izaberi sve</button><button id="clientCostClearEmployees" type="button">Poništi izbor</button></div><div class="client-cost-employee-list" id="clientCostEmployeeList"></div><select id="clientCostEmployees" multiple hidden></select></div>
      </div>
    </section>
    <section class="client-cost-kpis">
      <article><span>Ukupno vreme</span><strong id="clientCostHours">0h</strong></article>
      <article><span>Trošak rada</span><strong id="clientCostAmount">€ 0</strong></article>
      <article><span>Aktivnosti</span><strong id="clientCostEntries">0</strong></article>
      <article><span>Zaposlenih</span><strong id="clientCostPeople">0</strong></article>
      <article><span>Interno / Marketizo</span><strong id="clientCostInternal">€ 0</strong></article>
      <article><span>Neraspoređeno vreme</span><strong id="clientCostUnassigned">€ 0</strong></article>
    </section>
    <section class="panel"><p>Trošak rada računa se iz bruto plate i prosečnog broja radnih sati mesečno. Troškovi firme dodaju se samo kada su uneti za taj mesec. Posebni troškovi dodaju se izabranom klijentu. Za tekući mesec rezultat se menja dok zaposleni upisuju vreme.</p><p id="clientCostWarnings" role="status"></p></section>
    <section class="panel client-cost-results"><div class="panel-head"><div><p class="eyebrow">Analiza</p><h2>Utrošak po klijentu i zaposlenom</h2></div><span id="clientCostRange"></span></div><div id="clientCostRows"></div></section>`;
  main.append(view);

  const from = view.querySelector("#clientCostFrom");
  const to = view.querySelector("#clientCostTo");
  const clientSelect = view.querySelector("#clientCostClient");
  const employeeSelect = view.querySelector("#clientCostEmployees");
  const employeeSearch = view.querySelector("#clientCostEmployeeSearch");
  const employeeList = view.querySelector("#clientCostEmployeeList");
  const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const setPeriod = (period) => {
    const end = new Date();
    const start = new Date(end);
    if (period === "week") start.setDate(end.getDate() - ((end.getDay() + 6) % 7));
    if (period === "month") start.setDate(1);
    from.value = localDate(start);
    to.value = localDate(end);
    view.querySelectorAll("[data-cost-period]").forEach((item) => item.classList.toggle("active", item.dataset.costPeriod === period));
  };
  const employeeName = (id) => (state.employees || []).find((item) => item.id === id)?.name || "Nepoznat zaposleni";
  const clientName = (log) => log.clientName || (state.clients || []).find((item) => item.id === log.clientId)?.name || "Bez klijenta";
  const costs = window.MarketizoCosts;
  const money = (amount) => `€ ${amount.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const hours = (minutes) => `${(minutes / 60).toLocaleString("sr-RS", { maximumFractionDigits: 2 })}h`;

  const overhead = window.MarketizoOverhead;
  const settingsPanel = document.createElement('section');
  settingsPanel.className = 'panel company-cost-settings';
  settingsPanel.innerHTML = `<details><summary><strong>Fiksni i posebni troškovi po mesecu</strong></summary><p>Unesi mesečne troškove firme bez plata. Ti troškovi se raspoređuju prema sačuvanim radnim satima zaposlenih, uključujući osnivače. Za početak ili kraj rada tokom meseca uzima se srazmeran deo sati.</p><form id="overheadSettingsForm" class="client-cost-filter-grid"><label>Mesec<input name="month" type="month" required /></label><label>Fiksni troškovi bez plata (€)<input name="amount" type="number" min="0" max="10000000" step="0.01" required placeholder="Unesi mesečni iznos" /></label><label><input name="refreshCapacity" type="checkbox" /> Ponovo izračunaj sate za raspodelu troškova</label><button class="primary-button" type="submit">Sačuvaj mesec</button></form><p id="overheadCapacityInfo"></p><details><summary>Čiji sati ulaze u raspodelu troškova</summary><div id="overheadCapacityPeople"></div></details><form id="overheadExtraForm" class="client-cost-filter-grid"><label>Klijent<select name="clientId" required></select></label><label>Posebni troškovi klijenta za ovaj mesec (€)<input name="amount" type="number" min="0" max="10000000" step="0.01" required /></label><label>Opis<input name="note" maxlength="500" placeholder="Put, spoljni saradnik…" /></label><button class="secondary-button" type="submit">Sačuvaj posebni trošak</button></form><p>Posebni trošak je mesečni zbir za izabranog klijenta; ne dodaj ovde stavke koje su već u fiksnim troškovima ili platama.</p><p id="overheadSaveStatus" role="status"></p></details>`;
  view.insertBefore(settingsPanel, view.querySelector('.client-cost-kpis'));
  const settingForm = settingsPanel.querySelector('#overheadSettingsForm');
  const extraForm = settingsPanel.querySelector('#overheadExtraForm');
  const status = settingsPanel.querySelector('#overheadSaveStatus');
  settingForm.elements.month.value = currentMonthKey();
  function loadOverheadEditor() {
    const month = settingForm.elements.month.value;
    const saved = state.companyCostsByMonth?.[month];
    settingForm.elements.amount.value = saved ? saved.fixedAmount : '';
    settingForm.elements.refreshCapacity.checked = false;
    const people = saved?.capacity || overhead.capacity(state.employees, month);
    const total = people.reduce((n,e)=>n+e.monthlyHours,0);
    settingsPanel.querySelector('#overheadCapacityInfo').textContent = `${saved?'Sačuvani':'Predloženi'} sati za raspodelu troškova: ${hours(total*60)}. ${saved?'Promena iznosa ne menja broj ovih sati. Označi polje iznad ako želiš da se sati ponovo izračunaju.':'Troškovi firme još nisu uneti za ovaj mesec.'}`;
    settingsPanel.querySelector('#overheadCapacityPeople').textContent = people.map(e=>`${e.name}: ${hours(e.monthlyHours*60)}`).join(' · ');
    extraForm.elements.clientId.innerHTML = `<option value="">Izaberi klijenta</option>${(state.clients||[]).filter(c=>!/^marketizo digital/i.test(c.name)).map(c=>`<option value="${escapeInvoiceText(c.id)}">${escapeInvoiceText(c.name)}</option>`).join('')}`;
    extraForm.elements.amount.value = ''; extraForm.elements.note.value = '';
  }
  settingForm.elements.month.addEventListener('change',()=>{if(settingForm.elements.month.value)loadOverheadEditor();});
  extraForm.elements.clientId.addEventListener('change',()=>{const x=state.companyCostsByMonth?.[settingForm.elements.month.value]?.extras?.[extraForm.elements.clientId.value];extraForm.elements.amount.value=x?.amount??'';extraForm.elements.note.value=x?.note||'';});
  async function persistOverhead(form, mutate) {
    if(adminConfirmedSaveInFlight||!onlineHydrationComplete||currentAdminSession()?.role!=='full-admin') { status.textContent='Sačekaj učitavanje ili prethodno čuvanje. Troškove menja samo vlasnik.'; return; }
    const before=structuredClone(state);form.inert=true;status.textContent='Čuvanje…';
    try { mutate(); if(!overhead.validate(state.companyCostsByMonth))throw Error('Proveri iznos i fond sati. Fond mora biti veći od nule.');
      if(await confirmAdminSave(before)){status.textContent='Sačuvano na serveru.';loadOverheadEditor();render();}
      else status.textContent='Nije sačuvano. Unos je zadržan; pokušaj ponovo.';
    } catch(error){state=before;status.textContent=error.message;}finally{form.inert=false;}
  }
  settingForm.addEventListener('submit',event=>{event.preventDefault();const month=settingForm.elements.month.value,amount=Number(settingForm.elements.amount.value),refresh=settingForm.elements.refreshCapacity.checked;
    persistOverhead(settingForm,()=>{const old=state.companyCostsByMonth?.[month];state.companyCostsByMonth={...(state.companyCostsByMonth||{}),[month]:{...old,fixedAmount:amount,capacity:old&&!refresh?old.capacity:overhead.capacity(state.employees,month),extras:old?.extras||{},savedAt:new Date().toISOString()}};});});
  extraForm.addEventListener('submit',event=>{event.preventDefault();const month=settingForm.elements.month.value,id=extraForm.elements.clientId.value,amount=Number(extraForm.elements.amount.value),note=extraForm.elements.note.value.trim();
    if(!state.companyCostsByMonth?.[month]){status.textContent='Prvo sačuvaj fiksni trošak i fond za ovaj mesec.';return;}
    persistOverhead(extraForm,()=>{state.companyCostsByMonth[month].extras={...state.companyCostsByMonth[month].extras,[id]:{amount,note}};});});
  const overheadSummary=document.createElement('section'); overheadSummary.className='panel company-cost-summary';overheadSummary.innerHTML='<h2>Trošak sa fiksnim i posebnim izdacima</h2><div id="overheadTotals" role="status"></div><details><summary>Pokriće fiksnih troškova cele firme</summary><div id="overheadCompany"></div></details>';
  view.insertBefore(overheadSummary,view.querySelector('.client-cost-results'));
  loadOverheadEditor();

  const populate = () => {
    const keptClient = clientSelect.value;
    const keptEmployees = new Set([...employeeSelect.selectedOptions].map(item => item.value));
    clientSelect.innerHTML = `<option value="">Sve vreme: klijenti, interno i neraspoređeno</option><option value="__unassigned__">Neraspoređeno vreme</option>${(state.clients || []).slice().sort((a,b) => a.name.localeCompare(b.name)).map((item) => `<option value="${escapeInvoiceText(item.id)}">${escapeInvoiceText(item.name)}${item.status === "Aktivan" ? "" : " (" + escapeInvoiceText(item.status || "neaktivan") + ")"}</option>`).join("")}`;
    employeeSelect.innerHTML = (state.employees || []).slice().sort((a,b) => a.name.localeCompare(b.name)).map((item) => `<option value="${escapeInvoiceText(item.id)}">${escapeInvoiceText(item.name)}${item.status === "Neaktivan" ? " (neaktivan)" : ""}</option>`).join("");
    if ([...clientSelect.options].some(item => item.value === keptClient)) clientSelect.value = keptClient;
    [...employeeSelect.options].forEach(item => item.selected = keptEmployees.has(item.value));
    employeeList.innerHTML = clientCostEmployeeChoicesHtml(employeeSelect.options);
    employeeList.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => checkbox.addEventListener("change", () => {
      const option = [...employeeSelect.options].find((item) => item.value === checkbox.value);
      if (option) option.selected = checkbox.checked;
      render();
    }));
  };
  const render = () => {
    const selectedEmployees = new Set([...employeeSelect.selectedOptions].map((item) => item.value));
    const selectedClient = clientSelect.value;
    const selectedClientName = (state.clients || []).find((item) => item.id === selectedClient)?.name || "";
    const logs = (state.employeeWorkLogs || state.employeeLogs || []).filter((log) => {
      const date = String(log.date || "").slice(0, 10);
      if (!date || date < from.value || date > to.value) return false;
      const allocation = costs.bucket(log, state.clients);
      if (selectedEmployees.size && !selectedEmployees.has(log.employeeId)) return false;
      if (selectedClient === "__unassigned__" && allocation.kind !== "unassigned") return false;
      if (selectedClient && selectedClient !== "__unassigned__" && allocation.id !== selectedClient) return false;
      return true;
    });
    const groups = new Map();
    let totalMinutes = 0;
    let totalCost = 0;
    let internalCost = 0;
    let unassignedCost = 0;
    const warnings = new Set();
    logs.forEach((log) => {
      const minutes = costs.minutes(log);
      const employee = (state.employees || []).find((item) => item.id === log.employeeId);
      const rate = costs.terms(employee, log.date);
      const cost = minutes / 60 * rate.hourlyRate;
      const allocation = costs.bucket(log, state.clients);
      const client = allocation.name;
      if (!rate.valid) warnings.add(`Nevažeći uslovi za ${employeeName(log.employeeId)} (${String(log.date).slice(0, 7)}) — proveri unos.`);
      else if (!rate.confirmed) warnings.add(`Nepotvrđena bruto plata: ${employeeName(log.employeeId)} (${String(log.date).slice(0, 7)}). Trošak je procena po trenutnoj plati.`);
      if (allocation.kind === "internal" || /^marketizo digital/i.test(client)) internalCost += cost;
      if (allocation.kind === "unassigned") unassignedCost += cost;
      const key = `${allocation.id}::${log.employeeId}`;
      const group = groups.get(key) || { client, employee: employeeName(log.employeeId), minutes: 0, cost: 0, entries: 0, activities: new Set(), overhead: 0, missingOverhead: false, details: [] };
      const fixed = overhead.allocation(log, state.companyCostsByMonth);
      if(fixed===null) group.missingOverhead=true; else group.overhead+=fixed;
      group.details.push({activity:log.activityName||"Aktivnost",date:String(log.date||" ").slice(0,10),minutes,cost,fixed});
      group.minutes += minutes; group.cost += cost; group.entries += 1; group.activities.add(log.activityName || "Aktivnost"); groups.set(key, group);
      totalMinutes += minutes; totalCost += cost;
    });
    const rows = [...groups.values()].sort((a,b) => b.cost - a.cost);
    const periodMonths=overhead.months(from.value,to.value);
    const missingMonths=periodMonths.filter(m=>!overhead.rate(state.companyCostsByMonth,m));
    let extraTotal=0;
    const extraLines=[];
    periodMonths.forEach(m=>{Object.entries(state.companyCostsByMonth?.[m]?.extras||{}).forEach(([id,x])=>{if(selectedClient&&id!==selectedClient)return;extraTotal+=x.amount;extraLines.push(`${m} · ${(state.clients||[]).find(c=>c.id===id)?.name||id}: ${money(x.amount)}${x.note?' — '+x.note:''}`);});});
    const fixedTotal=rows.reduce((n,r)=>n+r.overhead,0);
    const complete=!missingMonths.length;
    overheadSummary.querySelector('#overheadTotals').innerHTML=`<div class="company-cost-cards"><article><span>Bruto rad</span><strong>${money(totalCost)}</strong><small>Po aktivnostima i platama</small></article><article><span>Fiksni deo</span><strong>${complete?money(fixedTotal):'Nije podešeno'}</strong><small>Prema sačuvanom fondu sati</small></article><article><span>Posebni troškovi</span><strong>${money(extraTotal)}</strong><small>Mesečni iznos za klijenta</small></article><article class="company-cost-total"><span>${complete?'Ukupan trošak':'Poznati deo troška'}</span><strong>${money(totalCost+fixedTotal+extraTotal)}</strong><small>${complete?'Bruto + fiksni + posebni':'Obračun nije potpun'}</small></article></div>${missingMonths.length?`<p class="company-cost-notice">Podesi fiksne troškove za: ${escapeInvoiceText(missingMonths.join(', '))}.</p>`:''}<p class="company-cost-footnote">Tekući mesec je privremen. Posebni troškovi važe za ceo mesec i celog klijenta, nezavisno od filtera dana i zaposlenih.</p>${extraLines.length?`<details><summary>Posebni troškovi — detalji</summary>${extraLines.map(line=>`<p>${escapeInvoiceText(line)}</p>`).join('')}</details>`:''}`;
    overheadSummary.querySelector('#overheadCompany').textContent=periodMonths.map(m=>{const r=overhead.rate(state.companyCostsByMonth,m);if(!r)return `${m}: nije podešeno.`;let assigned=0,internal=0; (state.employeeWorkLogs||[]).filter(l=>String(l.date).startsWith(m)).forEach(l=>{const b=costs.bucket(l,state.clients),v=overhead.allocation(l,state.companyCostsByMonth)||0;if(b.kind==='client'&&!/^marketizo digital/i.test(b.name))assigned+=v;else internal+=v;});return `${m}: fiksni troškovi ${money(r.fixedAmount)} / fond ${hours(r.hours*60)} = ${money(r.hourly)}/h; klijentima ${money(assigned)}, interno/neraspoređeni rad ${money(internal)}, ostatak kapaciteta ${money(r.fixedAmount-assigned-internal)}${r.fixedAmount<assigned+internal?' (rad prelazi sačuvan fond)':''}.`;}).join(' ')+ ' Pregled cele firme koristi sve unose celog meseca, nezavisno od filtera zaposlenih i dana.';
    view.querySelector("#clientCostHours").textContent = hours(totalMinutes);
    view.querySelector("#clientCostAmount").textContent = money(totalCost);
    view.querySelector("#clientCostEntries").textContent = logs.length;
    view.querySelector("#clientCostPeople").textContent = new Set(logs.map((item) => item.employeeId)).size;
    view.querySelector("#clientCostInternal").textContent = money(internalCost);
    view.querySelector("#clientCostUnassigned").textContent = money(unassignedCost);
    view.querySelector("#clientCostWarnings").textContent = [...warnings, ...(unassignedCost > 0 ? ["Neraspoređeno vreme je uključeno u zbir, ali nije pripisano klijentu ili internom Marketizu."] : [])].join(" ");
    view.querySelector("#clientCostRange").textContent = `${from.value} – ${to.value}`;
    view.querySelector("#clientCostRows").innerHTML = rows.length ? `<div class="client-cost-table"><div class="client-cost-table-head"><span>Klijent</span><span>Zaposleni</span><span>Aktivnosti</span><span>Vreme</span><span>Trošak rada i firme</span></div>${rows.map((row) => `<div class="client-cost-table-row"><strong>${escapeInvoiceText(row.client)}</strong><span>${escapeInvoiceText(row.employee)}</span><button type="button" class="client-cost-activity-button" aria-expanded="false"><b>${row.entries} ${row.entries === 1 ? 'unos' : 'unosa'}</b><small>Prikaži sve</small></button><span>${hours(row.minutes)}</span><div><div class="company-cost-breakdown"><small>Bruto <b>${money(row.cost)}</b></small><small>Fiksni <b>${row.missingOverhead?'nije podešeno':money(row.overhead)}</b></small><strong>${row.missingOverhead?'Nepotpun obračun':money(row.cost+row.overhead)}</strong></div><details><summary>Detalji aktivnosti</summary><div class="company-activity-details"><div class="company-activity-detail-row company-activity-detail-head"><span>Aktivnost / datum</span><span>Vreme</span><span>Bruto rad</span><span>Fiksni deo</span></div>${row.details.map(d=>`<div class="company-activity-detail-row"><span>${escapeInvoiceText(d.activity)}<small>${escapeInvoiceText(d.date)}</small></span><span>${hours(d.minutes)}</span><span>${money(d.cost)}</span><span>${d.fixed===null?'Nije podešeno':money(d.fixed)}</span></div>`).join('')}<div class="company-activity-detail-row company-activity-detail-total"><strong>Zbir · ${row.entries} ${row.entries === 1 ? 'unos' : 'unosa'}</strong><strong>${hours(row.minutes)}</strong><strong>${money(row.cost)}</strong><strong>${row.missingOverhead?'Nije podešeno':money(row.overhead)}</strong></div></div></details></div></div>`).join("")}</div>` : `<div class="empty-state">Nema upisanih aktivnosti za izabrane filtere.</div>`;
    view.querySelectorAll('.client-cost-table-row').forEach((row, index) => {
      const trigger = row.querySelector('.client-cost-activity-button');
      const details = row.querySelector('details');
      details.id = `client-cost-details-${index}`;
      trigger.setAttribute('aria-controls', details.id);
      const sync = () => {
        trigger.setAttribute('aria-expanded', String(details.open));
        trigger.querySelector('small').textContent = details.open ? 'Sakrij unose' : 'Prikaži sve';
      };
      trigger.addEventListener('click', () => { details.open = !details.open; sync(); });
      details.addEventListener('toggle', sync);
    });
  };
  const show = (event) => {
    document.querySelectorAll(".view").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".sidebar .nav-item").forEach((item) => item.classList.remove("active"));
    view.classList.add("active"); button.classList.add("active");
    document.body.dataset.activeView = "clientCosts";
    setText("pageTitle", "Trošak klijenata");
    updateContextActions("clientCosts");
    if (location.hash !== "#client-costs") history.pushState(null, "", "#client-costs");
    populate(); loadOverheadEditor(); render();
  };
  button.addEventListener("click", show);
  window.addEventListener("hashchange", () => { if (location.hash === "#client-costs") show(); });
  view.querySelectorAll("[data-cost-period]").forEach((item) => item.addEventListener("click", () => { setPeriod(item.dataset.costPeriod); render(); }));
  [from, to, clientSelect, employeeSelect].forEach((item) => item.addEventListener("change", render));
  employeeSearch.addEventListener("input", () => { const query = employeeSearch.value.trim().toLowerCase(); employeeList.querySelectorAll("label").forEach((item) => item.hidden = Boolean(query) && !item.dataset.employeeName.includes(query)); });
  view.querySelector("#clientCostSelectAll").addEventListener("click", () => { employeeList.querySelectorAll('input[type="checkbox"]:not(:disabled)').forEach((item) => item.checked = true); [...employeeSelect.options].forEach((item) => item.selected = true); render(); });
  view.querySelector("#clientCostClearEmployees").addEventListener("click", () => { employeeList.querySelectorAll('input[type="checkbox"]').forEach((item) => item.checked = false); [...employeeSelect.options].forEach((item) => item.selected = false); render(); });
  view.querySelector("#clientCostReset").addEventListener("click", () => { clientSelect.value = ""; employeeSearch.value = ""; employeeList.querySelectorAll("label").forEach((item) => { item.hidden = false; item.querySelector("input").checked = false; }); [...employeeSelect.options].forEach((item) => item.selected = false); setPeriod("month"); employeeSelect.dispatchEvent(new Event("change", { bubbles: true })); });
  setPeriod("month"); populate();
  window.addEventListener("marketizo-cost-data-ready", () => {
    if (view.classList.contains("active")) { populate(); if(!settingForm.elements.amount.value)loadOverheadEditor(); render(); }
  });
  if (location.hash === "#client-costs") show();
}

setupClientCostAnalysis();

const oneOnOneQuestions = [
  "Kako si generalno od prošlog 1:1 – u glavi i energiji?",
  "Da li se nešto privatno dešavalo što utiče na tvoj fokus ili rad?",
  "Kako je sa klijentima?",
  "Da li ima nešto što treba da znam kako bismo lakše isplanirali narednih 30 dana?",
  "Šta ti trenutno najviše uzima energiju u poslu, a ne daje rezultat?",
  "Šta ti je u poslednjih 30 dana išlo najbolje i zašto?",
  "Gde najčešće kasnimo ili grešimo i zbog čega se to ponavlja?",
  "Da možeš jednu stvar da ukloniš iz svog posla – šta bi to bilo?",
  "Da li su ti očekivanja, rokovi i prioriteti uvek jasni?",
  "Šta bi pojednostavio ili automatizovao odmah da možeš?",
  "Gde misliš da trenutno ne daješ maksimum i šta ti tu konkretno fali i šta ćemo da uradimo po tom pitanju?",
  "Kako ocenjuješ komunikaciju u timu (1–10) i šta bi je podiglo za +2?",
  "Da li vidiš sebe ovde za 6–12 meseci i u kojoj ulozi?",
  "Šta ja mogu da radim drugačije da bi ti radio brže, lakše i kvalitetnije?",
  "Koja je jedna konkretna stvar koju menjamo do sledećeg 1:1?",
];

function setupStructuredOneOnOneForm() {
  const form = document.getElementById("employeeOneOnOneForm");
  if (!form || form.dataset.structuredReady) return;
  form.dataset.structuredReady = "true";
  const grid = form.querySelector(".form-grid");
  const employeeField = form.querySelector("#oneOnOneEmployeeSelect")?.closest("label");
  const dateField = form.querySelector('input[name="date"]')?.closest("label");
  const titleField = form.querySelector('input[name="title"]')?.closest("label");
  const noteField = form.querySelector('textarea[name="note"]')?.closest("label");
  if (!grid || !employeeField || !dateField || !titleField || !noteField) return;
  titleField.hidden = true;
  titleField.querySelector("input").required = false;
  noteField.remove();
  grid.prepend(dateField, employeeField);
  const questions = document.createElement("section");
  questions.className = "one-on-one-questionnaire span-2";
  questions.innerHTML = `<h3>Pitanja za 1:1</h3><p>Pitanja nisu obavezna. Popuni odgovore koje imaš i sačuvaj belešku.</p>${oneOnOneQuestions.map((question, index) => `<details class="one-on-one-question" ${index === 0 ? "open" : ""}><summary><span>${index + 1}.</span>${escapeInvoiceText(question)}</summary><label>Odgovor<textarea name="oneOnOneAnswer${index}" rows="4" placeholder="Upiši odgovor..."></textarea></label></details>`).join("")}`;
  grid.append(questions, titleField);

  const history = document.getElementById("employeeOneOnOneRows");
  if (history) {
    const historyBlock = document.createElement("section");
    historyBlock.className = "one-on-one-history span-2";
    historyBlock.innerHTML = "<h3>Prethodne 1:1 beleške</h3><p>Izaberi zaposlenog iznad, zatim otvori sastanak po datumu.</p>";
    historyBlock.append(history);
    form.insertAdjacentElement("afterend", historyBlock);
  }
  form.querySelector("#oneOnOneEmployeeSelect")?.addEventListener("change", (event) => {
    selectedEmployeeId = event.target.value;
    renderEmployeeOneOnOneRows();
  });
}

setupStructuredOneOnOneForm();

function setupEmployeeActivityCategories() {
  const form = document.getElementById("employeeActivityForm");
  if (!form || form.dataset.categoriesReady) return;
  form.dataset.categoriesReady = "true";
  const submitArea = form.querySelector(".admin-submit") || form.lastElementChild;
  const field = document.createElement("label");
  field.className = "activity-category-field";
  field.innerHTML = `Kategorija aktivnosti
    <select id="employeeActivityCategory" name="category" required>
      <option value="">Izaberi kategoriju</option>
      <option>SMM</option><option>Scenario</option><option>Sastanci</option><option>Snimatelji</option><option>Sales tim</option><option>Editori</option><option>Media Buying</option>
      <option value="__new__">+ Nova kategorija</option>
    </select>
    <input id="employeeActivityNewCategory" name="newCategory" type="text" placeholder="Naziv nove kategorije" hidden />`;
  form.insertBefore(field, submitArea);
  const select = field.querySelector("select");
  const newCategory = field.querySelector("input");
  const knownCategories = new Set([
    ...(state.employeeActivities || []).map((activity) => activity.category),
    ...(state.employeeActivityCategories || []),
  ]);
  knownCategories.forEach((category) => {
    if (!category) return;
    if ([...select.options].some((option) => option.value === category)) return;
    select.querySelector('option[value="__new__"]').insertAdjacentHTML("beforebegin", `<option value="${escapeInvoiceText(category)}">${escapeInvoiceText(workActivityCategoryLabel(category))}</option>`);
  });
  select.addEventListener("change", () => {
    const creating = select.value === "__new__";
    newCategory.hidden = !creating;
    newCategory.required = creating;
    if (creating) newCategory.focus();
  });


}

setupEmployeeActivityCategories();

function setupEmployeeHourDeduction() {
  const workPanel = document.getElementById("employeeWorkForm")?.closest(".employee-work-panel");
  if (!workPanel || document.getElementById("employeeHourDeductionForm")) return;
  const panel = document.createElement("section");
  panel.className = "panel employee-work-panel hour-deduction-panel";
  panel.dataset.workEntrySubsection = "hours";
  const activeWorkEntrySubsection = location.hash.startsWith("#work/")
    ? location.hash.split("/")[1]
    : "hours";
  panel.classList.toggle("work-entry-subsection-hidden", activeWorkEntrySubsection !== "hours");
  panel.innerHTML = `
    <div class="panel-head">
      <div><p class="eyebrow">Korekcija salda</p><h2>Oduzmi minute</h2></div>
      <span>ne menja postojeće aktivnosti</span>
    </div>
    <form id="employeeHourDeductionForm" class="admin-form compact-action-form">
      <label>Zaposleni<select id="hourDeductionEmployeeSelect" name="employeeId" required></select></label>
      <label>Datum<input name="date" type="date" required /></label>
      <label>Minuta za oduzimanje<input name="minutes" type="number" min="1" max="10000" step="1" value="30" required /></label>
      <label class="span-2">Razlog<input name="reason" required placeholder="npr. korekcija prethodnog salda" /></label>
      <button class="primary-button deduction-button" type="submit">Oduzmi minute</button>
    </form>
    <div class="setup-list hour-deduction-list" id="employeeHourDeductionList"></div>`;
  workPanel.insertAdjacentElement("afterend", panel);
  const dateInput = panel.querySelector('input[name="date"]');
  dateInput.value = currentDateKey();
  panel.querySelector("form").addEventListener("submit", async (event) => {
    const form = event.currentTarget;
    if (form.dataset.saving) { event.preventDefault(); return; }
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const employee = (state.employees || []).find((item) => item.id === formData.get("employeeId"));
    const minutes = Math.max(1, Math.round(parseNumber(formData.get("minutes"), 0)));
    const reason = String(formData.get("reason") || "").trim();
    const date = String(formData.get("date") || currentDateKey());
    if (!employee || !reason || !minutes) return;
    if (!confirm(`Oduzeti ${minutes} minuta od salda zaposlenog ${employee.name}?\n\nRazlog: ${reason}`)) return;
    state.employeeHourAdjustments = state.employeeHourAdjustments || [];
    const adjustment = { id: crypto.randomUUID(), employeeId: employee.id, date, minutes, reason, createdAt: new Date().toISOString() };
    state.employeeHourAdjustments.unshift(adjustment);
    selectedEmployeeId = employee.id;
    form.dataset.saving = "true";
    const result = onlineHydrationComplete && window.MarketizoRemote ? await saveState() : { ok: false, error: "Sačekaj da se učitaju online podaci." };
    delete form.dataset.saving;
    if (!result?.ok) {
      state.employeeHourAdjustments = state.employeeHourAdjustments.filter((item) => item.id !== adjustment.id);
      window.MarketizoRemote?.cache?.(state);
      showToast("Korekcija nije sačuvana", result?.error || "Pokušaj ponovo.", "warn");
      return;
    }
    form.reset();
    form.elements.date.value = currentDateKey();
    form.elements.minutes.value = 30;
    renderAll();
    showToast("Saldo je korigovan", `${employee.name}: oduzeto ${minutes} minuta.`, "ok");
  });
}

function renderEmployeeHourAdjustments() {
  const target = document.getElementById("employeeHourDeductionList");
  if (!target) return;
  const adjustments = (state.employeeHourAdjustments || []).slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
  target.innerHTML = adjustments.length
    ? adjustments.slice(0, 20).map((adjustment) => {
      const employee = (state.employees || []).find((item) => item.id === adjustment.employeeId);
      return `<div class="setup-item hour-deduction-row"><strong>−${adjustment.minutes} min</strong><span>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${formatDate(adjustment.date)}<br />${escapeInvoiceText(adjustment.reason)}</span>${window.MarketizoCompTime?.isAutomatic(adjustment) ? `<button class="edit-button" data-cancel-comp-time="${escapeInvoiceText(adjustment.absenceId)}" type="button">Otkaži odsustvo</button>` : `<button class="edit-button" data-undo-hour-deduction="${escapeInvoiceText(adjustment.id)}" type="button">Poništi korekciju</button>`}</div>`;
    }).join("")
    : `<div class="empty-state">Još nema korekcija salda.</div>`;
  target.querySelectorAll("[data-cancel-comp-time]").forEach(button => button.addEventListener("click", () => cancelCompTimeAbsence(button.dataset.cancelCompTime)));
  target.querySelectorAll("[data-undo-hour-deduction]").forEach((button) => button.addEventListener("click", async () => {
    const adjustment = (state.employeeHourAdjustments || []).find((item) => item.id === button.dataset.undoHourDeduction);
    if (!adjustment || !confirm(`Poništiti korekciju od ${adjustment.minutes} minuta?`)) return;
    if (button.disabled) return;
    button.disabled = true;
    state.employeeHourAdjustments = state.employeeHourAdjustments.filter((item) => item.id !== adjustment.id);
    const result = await saveState();
    button.disabled = false;
    if (!result?.ok) {
      state.employeeHourAdjustments.push(adjustment);
      window.MarketizoRemote?.cache?.(state);
      showToast("Poništavanje nije sačuvano", result?.error || "Pokušaj ponovo.", "warn");
      return;
    }
    renderAll();
    showToast("Korekcija je poništena", "Saldo je vraćen za izabrani broj minuta.", "ok");
  }));
}

setupEmployeeHourDeduction();

function setupExistingGoalProgressEditor() {
  const form = document.getElementById("employeeGoalForm");
  const employeeSelect = form?.elements?.employeeId;
  if (!form || !employeeSelect || document.getElementById("existingGoalProgressEditor")) return;
  const section = document.createElement("section");
  section.id = "existingGoalProgressEditor";
  section.className = "existing-goal-editor";
  form.insertAdjacentElement("afterend", section);
  const render = () => {
    const employeeId = employeeSelect.value;
    const employee = employeeById(employeeId);
    const goals = (state.employeeGoals || []).filter((goal) => goal.employeeId === employeeId).sort((a,b) => String(b.endDate || "").localeCompare(String(a.endDate || "")));
    section.innerHTML = `<div class="panel-head"><div><p class="eyebrow">Aktivni razvoj</p><h3>Postojeći ciljevi: ${escapeInvoiceText(employee?.name || "zaposleni")}</h3></div><span>${goals.length} ciljeva</span></div>${goals.length ? goals.map((goal) => `<div class="existing-goal-row" data-existing-goal-id="${escapeInvoiceText(goal.id)}"><div><strong>${escapeInvoiceText(goal.title)}</strong><span>${escapeInvoiceText(goal.target || "Bez opisa")} · rok ${formatDate(goal.endDate)}</span></div><div class="admin-goal-progress"><input type="range" min="0" max="100" step="5" value="${goal.progress || 0}" aria-label="Napredak za ${escapeInvoiceText(goal.title)}" /><output>${goal.progress || 0}%</output><button type="button">Sačuvaj napredak</button></div></div>`).join("") : `<div class="empty-state">Ovaj zaposleni nema unetih ciljeva.</div>`}`;
    section.querySelectorAll("[data-existing-goal-id]").forEach((row) => {
      const slider = row.querySelector('input[type="range"]');
      const output = row.querySelector("output");
      slider.addEventListener("input", () => output.value = `${slider.value}%`);
      row.querySelector("button").addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

        const goal = (state.employeeGoals || []).find((item) => item.id === row.dataset.existingGoalId);
        if (!goal) return;
        goal.progress = Number(slider.value);
        if (goal.progress >= 100) { goal.status = "Završeno"; goal.completedDate = goal.completedDate || currentDateKey(); }
        else if (goal.status === "Završeno") { goal.status = "U toku"; goal.completedDate = ""; }
        if (!(await confirmAdminSave(_confirmedBefore))) return;
        render();
        showToast("Napredak sačuvan", `${employee?.name || "Zaposleni"}: ${goal.progress}%`, "ok");
      });
    });
  };
  employeeSelect.addEventListener("change", () => window.setTimeout(render, 0));
  new MutationObserver(render).observe(employeeSelect, { childList: true });
  window.renderExistingGoalProgressEditor = render;
  render();
}

setupExistingGoalProgressEditor();


function setupCompactClientFilters() {
  const root = document.getElementById("clients");
  if (!root || root.dataset.compactFiltersReady) return;
  root.dataset.compactFiltersReady = "true";
  const allButtons = [...root.querySelectorAll("button")];
  const countries = ["Svi", "Austrija", "Nemačka", "Srbija", "Hrvatska"];
  const statuses = ["Svi statusi", "Aktivni", "Neaktivni", "Arhivirani"];
  const countryButtons = allButtons.filter((button) => countries.includes(button.textContent.trim()));
  const statusButtons = allButtons.filter((button) => statuses.includes(button.textContent.trim()));
  const anchor = countryButtons[0]?.parentElement || statusButtons[0]?.parentElement;
  if (!anchor) return;
  [...countryButtons, ...statusButtons].forEach((button) => button.classList.add("legacy-client-filter"));
  const filters = document.createElement("div");
  filters.className = "compact-client-filters";
  filters.innerHTML = `
    <label><span>Država</span><select id="compactClientCountry">${countries.map((label) => `<option>${escapeInvoiceText(label)}</option>`).join("")}</select></label>
    <label><span>Status</span><select id="compactClientStatus">${statuses.map((label) => `<option>${escapeInvoiceText(label)}</option>`).join("")}</select></label>`;
  anchor.append(filters);
  filters.querySelector("#compactClientCountry").addEventListener("change", (event) => countryButtons.find((button) => button.textContent.trim() === event.target.value)?.click());
  filters.querySelector("#compactClientStatus").addEventListener("change", (event) => statusButtons.find((button) => button.textContent.trim() === event.target.value)?.click());
}

function hideJsonDownloadAction() {
  [...document.querySelectorAll(".top-actions button, .topbar button")]
    .filter((button) => button.textContent.trim() === "⇩")
    .forEach((button) => {
      button.hidden = true;
      button.setAttribute("aria-hidden", "true");
    });
}

setupCompactClientFilters();
hideJsonDownloadAction();

function renderEmployeeOneOnOneRows() {
  const rows = (state.employeeOneOnOnes || [])
    .filter(selectedEmployeeFilter)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const target = document.getElementById("employeeOneOnOneRows");
  if (!target) return;
  target.querySelectorAll("details[data-one-on-one-id][open]").forEach((details) => {
    openEmployeeOneOnOneIds.add(details.dataset.oneOnOneId);
  });
  target.innerHTML = rows.length
    ? rows
        .map((note) => {
          const employee = employeeById(note.employeeId);
          const blocks = String(note.note || "").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
          return `<details class="setup-item one-on-one-card" data-one-on-one-id="${escapeInvoiceText(note.id)}" ${openEmployeeOneOnOneIds.has(note.id) ? "open" : ""}>
            <summary><strong>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${escapeInvoiceText(note.title || "1:1")}</strong><span>${formatDate(note.date)}</span></summary>
            <div class="one-on-one-answers">${blocks.map((block) => { const lines = block.split("\n").filter(Boolean); return `<div class="one-on-one-answer"><strong>${escapeInvoiceText(lines[0] || "Beleška")}</strong><p>${escapeInvoiceText(lines.slice(1).join("\n") || "Bez upisanog odgovora.").replace(/\n/g, "<br />")}</p></div>`; }).join("")}</div>
          </details>`;
        })
        .join("")
    : `<div class="empty-state">Nema 1:1 beleški.</div>`;
  target.querySelectorAll("details[data-one-on-one-id]").forEach((details) => {
    details.addEventListener("toggle", () => {
      if (details.open) openEmployeeOneOnOneIds.add(details.dataset.oneOnOneId);
      else openEmployeeOneOnOneIds.delete(details.dataset.oneOnOneId);
    });
  });
}

function renderCompanyPlanList() {
  const rows = (state.companyPlans || [])
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 8);
  const target = document.getElementById("companyPlanList");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows
        .map(
          (plan) => `
          <div class="setup-item">
            <strong>${formatDate(plan.date).slice(0, 5)}</strong>
            <span>${escapeInvoiceText(plan.type)} · ${escapeInvoiceText(plan.title)}<br />${escapeInvoiceText(plan.note)}</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Nema unetog plana firme.</div>`;
}

function renderEmployeeReportRows(monthKey) {
  const rows = (state.employeeReports || [])
    .filter((report) => String(report.date || "").startsWith(monthKey))
    .filter(selectedEmployeeFilter)
    .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date))
    .map((report) => {
      const employee = employeeById(report.employeeId);
      const recipient = report.recipientId === "admin" || !report.recipientId ? "Admin" : employeeById(report.recipientId)?.name || "Lider";
      return `
      <tr>
        <td>${formatDate(report.date)}</td>
        <td>${escapeInvoiceText(employee?.name || "Zaposleni")}</td>
        <td>${escapeInvoiceText(recipient)}</td>
        <td>${escapeInvoiceText(report.positive || "")}</td>
        <td>${escapeInvoiceText(report.negative || "")}</td>
        <td>${escapeInvoiceText(report.note || "")}</td>
      </tr>`;
    });
  setText("employeeOpsCount", `${rows.length} izveštaja`);
  const reportRows = document.getElementById("employeeReportRows");
  if (reportRows) reportRows.innerHTML = rows.join("") || `<tr><td colspan="6">Nema izveštaja za ovaj mesec.</td></tr>`;
}

function confirmCompTimeAbsence(absence) {
  if (absence.type !== "Slobodno za prekovremene sate") return true;
  const comp = window.MarketizoCompTime;
  if (!comp) { alert("Obračun slobodnih sati nije učitan. Osveži stranicu pa pokušaj ponovo."); return false; }
  try {
    const planned = comp.plan(state, absence, isAustrianWorkingDay).reduce((sum, day) => sum + day.minutes, 0);
    const change = planned - comp.total(state, absence.id);
    if (change <= 0) return true;
    const employee = employeeById(absence.employeeId);
    const balance = employeeHourBalance(employee, currentMonthKey());
    const original = state;
    const preview = structuredClone(state);
    preview.employeeAbsences = [...(preview.employeeAbsences || []).filter(item => item.id !== absence.id), { ...absence, status: "Odobreno" }];
    preview.employeeHourAdjustments = [...(preview.employeeHourAdjustments || []).filter(item => !(comp.isAutomatic(item) && item.absenceId === absence.id)), { id: "comp-time-preview", employeeId: absence.employeeId, date: comp.approvalDate(), minutes: planned, reason: "Pregled obračuna" }];
    let after;
    // Balance functions are synchronous and read-only. Preview both the released
    // attendance target and the debit, including past dates and saved overrides.
    try { state = preview; after = employeeHourBalance(employee, currentMonthKey()); }
    finally { state = original; }
    return confirm(`Slobodno za prekovremene sate: ${change} min (${Math.round(change / 60 * 100) / 100} h) biće skinuto iz salda nakon čuvanja.\nTrenutni saldo: ${formatHourBalance(balance)}. Posle odobrenja: ${formatHourBalance(after)}.${after < 0 ? "\nUPOZORENJE: saldo prelazi u minus. Odobravanje je dozvoljeno." : ""}\nPotvrdi odobravanje?`);
  } catch (error) { alert(error.message); return false; }
}

async function cancelCompTimeAbsence(id) {
  if (adminConfirmedSaveInFlight) return;
  const absence = (state.employeeAbsences || []).find(item => item.id === id);
  if (!absence || absence.type !== "Slobodno za prekovremene sate" || absence.status !== "Odobreno") return;
  const minutes = window.MarketizoCompTime?.total(state, id) || 0;
  if (!confirm(`Otkazati ovo odsustvo? Automatsko zaduženje od ${minutes} min biće poništeno nakon čuvanja. Za protekle datume ponovo važi obaveza upisa rada.`)) return;
  const before = structuredClone(state);
  absence.status = "Otkazano";
  absence.cancelledAt = new Date().toISOString();
  absence.cancelledBy = "Admin";
  notifyOnce({ key: `comp-time-cancelled-${id}`, scope: "employee", targetId: absence.employeeId, type: "info", title: "Slobodno za prekovremene sate je otkazano", message: `Odsustvo ${formatDate(absence.startDate)} – ${formatDate(absence.endDate)} je otkazano. Automatsko zaduženje salda je poništeno.` });
  try { if (!(await confirmAdminSave(before))) return; }
  catch (error) {
    state = before;
    window.MarketizoRemote?.cache?.(state);
    renderAll();
    showToast("Otkazivanje nije potvrđeno", "Odsustvo i zaduženje ostaju sačuvani. Pokušaj ponovo.", "warn");
    return;
  }
  renderAll();
  showToast("Odsustvo otkazano", "Automatsko zaduženje salda je poništeno.", "ok");
}

async function approveAbsence(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const absence = state.employeeAbsences.find((item) => item.id === id);
  if (!absence || absence.status !== "Zatraženo") return;
  const employee = employeeById(absence.employeeId);
  if (absence.type === "Slobodno za prekovremene sate" ? !confirmCompTimeAbsence(absence) : !confirm(`Prihvatiti zahtev za ${absence.type} zaposlenog ${employee?.name || "Zaposleni"}?`)) return;
  pendingAbsenceDecisions.set(id, structuredClone(absence));
  renderPendingAdminRequests();
  absence.status = "Odobreno";
  absence.approvedAt = new Date().toISOString();
  absence.approvedBy = "Admin";
  state.notifications = (state.notifications || []).filter((item) => item.key !== `absence-request-${absence.id}`);
  notifyOnce({
    key: `absence-approved-${absence.id}`,
    scope: "employee",
    targetId: absence.employeeId,
    type: "ok",
    title: "Odmor je odobren",
    message: `${absence.type} od ${formatDate(absence.startDate)} do ${formatDate(absence.endDate)} je odobren.`,
  });
  notifyOnce({
    key: `absence-approved-admin-${absence.id}`,
    scope: "admin",
    type: "ok",
    title: "Odmor odobren",
    message: `${employee?.name || "Zaposleni"} ima odobren ${absence.type} od ${formatDate(absence.startDate)} do ${formatDate(absence.endDate)}.`,
  });
  let confirmed = false;
  try { confirmed = await confirmAdminSave(_confirmedBefore); }
  catch (error) { state = _confirmedBefore; window.MarketizoRemote?.cache?.(state); showToast("Nije sačuvano", "Zahtev ostaje otvoren. Pokušaj ponovo.", "warn"); }
  finally { pendingAbsenceDecisions.delete(id); renderPendingAdminRequests(); }
  if (!confirmed) return;
  renderAll();
}

async function rejectAbsence(id) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const absence = state.employeeAbsences.find((item) => item.id === id);
  if (!absence || absence.status !== "Zatraženo") return;
  const employee = employeeById(absence.employeeId);
  const reason = String(prompt(`Zašto se odbija zahtev zaposlenog ${employee?.name || "Zaposleni"}?`) || "").trim();
  if (!reason) {
    alert("Razlog odbijanja je obavezan. Zahtev nije promenjen.");
    return;
  }
  pendingAbsenceDecisions.set(id, structuredClone(absence));
  renderPendingAdminRequests();
  absence.status = "Odbijeno";
  absence.rejectedAt = new Date().toISOString();
  absence.rejectedBy = "Admin";
  absence.rejectionReason = reason;
  state.notifications = (state.notifications || []).filter((item) => item.key !== `absence-request-${absence.id}`);
  notifyOnce({
    key: `absence-rejected-${absence.id}`,
    scope: "employee",
    targetId: absence.employeeId,
    type: "danger",
    title: "Zahtev za odmor je odbijen",
    message: `${absence.type} od ${formatDate(absence.startDate)} do ${formatDate(absence.endDate)} nije odobren. Razlog: ${reason}`,
  });
  let confirmed = false;
  try { confirmed = await confirmAdminSave(_confirmedBefore); }
  catch (error) { state = _confirmedBefore; window.MarketizoRemote?.cache?.(state); showToast("Nije sačuvano", "Zahtev ostaje otvoren. Pokušaj ponovo.", "warn"); }
  finally { pendingAbsenceDecisions.delete(id); renderPendingAdminRequests(); }
  if (!confirmed) return;
  renderAll();
  showToast("Zahtev je odbijen", `${employee?.name || "Zaposleni"} će videti razlog odbijanja.`, "warn");
}

function renderEmployeeTeamTimeline(monthKey) {
  const target = document.getElementById("employeeTeamTimeline");
  if (!target) return;
  const plans = (state.companyPlans || [])
    .filter((plan) => String(plan.date || "").startsWith(monthKey))
    .map((plan) => ({
      date: plan.date,
      type: plan.type,
      title: plan.title,
      note: plan.note,
      className: "ok",
    }));
  const absences = (state.employeeAbsences || [])
    .filter((absence) => absence.status === "Odobreno")
    .filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(monthKey)))
    .map((absence) => {
      const employee = employeeById(absence.employeeId);
      return {
        date: absence.startDate,
        type: absence.type,
        title: employee?.name || "Zaposleni",
        note: `${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}${absence.note ? ` · ${absence.note}` : ""}`,
        className: absence.type === "Bolovanje" ? "danger" : "warn",
      };
    });
  const rows = [...plans, ...absences].sort((a, b) => new Date(a.date) - new Date(b.date));
  target.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
          <div class="setup-item alert-item ${row.className}">
            <strong>${formatDate(row.date).slice(0, 5)}</strong>
            <span>${escapeInvoiceText(row.type)} · ${escapeInvoiceText(row.title)}<br />${escapeInvoiceText(row.note || "")}</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Nema unetih datuma ili odsustava za ovaj mesec.</div>`;
}

function calendarAbsences(monthKey, includeRequests = false) {
  return (state.employeeAbsences || []).filter((absence) => {
    if (absence.hidden) return false;
    if (!includeRequests && absence.status === "Zatraženo") return false;
    return dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(monthKey));
  });
}

function renderEmployeeCalendar(monthKey, employees, targetId = "employeeCalendar", summaryId = "employeeCalendarSummary", includeRequests = false) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const days = monthDayKeys(monthKey);
  const firstDay = parseDate(days[0]).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const blanks = Array.from({ length: offset }, () => `<div class="calendar-day empty"></div>`).join("");
  const monthAbsences = calendarAbsences(monthKey, includeRequests);
  const monthPlans = (state.companyPlans || []).filter((plan) => String(plan.date || "").startsWith(monthKey));
  setText(summaryId, `${monthLabel(monthKey)} · ${monthAbsences.length} odsustava · ${monthPlans.length} bitnih datuma`);
  target.innerHTML = `
    <div class="calendar-weekdays">
      <span>Pon</span><span>Uto</span><span>Sre</span><span>Čet</span><span>Pet</span><span>Sub</span><span>Ned</span>
    </div>
    <div class="calendar-grid">
      ${blanks}
      ${days
        .map((day) => {
          const holiday = publicHolidayName(day);
          const companyDay = companySpecialDayName(day);
          const absences = monthAbsences.filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).includes(day));
          const plans = monthPlans.filter((plan) => plan.date === day);
          const classes = ["calendar-day"];
          if (isWeekend(day)) classes.push("weekend");
          if (holiday) classes.push("holiday");
          if (absences.length) classes.push("has-absence");
          const absentNames = absences.map((absence) => (employees.find((item) => item.id === absence.employeeId) || employeeById(absence.employeeId))?.name || "Zaposleni");
          return `
          <div class="${classes.join(" ")}" data-calendar-date="${day}" role="button" tabindex="0">
            <strong>${Number(day.slice(-2))}</strong>
            ${holiday ? `<span class="calendar-note holiday-note">${holiday}</span>` : ""}
            ${companyDay ? `<span class="calendar-note company-note">${companyDay}</span>` : ""}
            ${plans.length ? `<span class="calendar-note plan-note">${escapeInvoiceText(plans[0].title)}${plans.length > 1 ? ` +${plans.length - 1}` : ""}</span>` : ""}
            ${absentNames.length ? `<span class="calendar-note vacation-note">${escapeInvoiceText(absentNames.slice(0, 2).join(", "))}${absentNames.length > 2 ? ` +${absentNames.length - 2}` : ""}</span>` : ""}
          </div>`;
        })
        .join("")}
    </div>`;
  target.querySelectorAll("[data-calendar-date]").forEach((cell) => {
    const showDetails = () => {
      const day = cell.dataset.calendarDate;
      const absences = monthAbsences.filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).includes(day));
      const plans = monthPlans.filter((plan) => plan.date === day);
      if (!absences.length && !plans.length) return;
      const lines = [formatDate(day)];
      plans.forEach((plan) => lines.push(`Bitni datum: ${plan.title}${plan.note ? ` - ${plan.note}` : ""}`));
      absences.forEach((absence) => lines.push(`${employeeById(absence.employeeId)?.name || "Zaposleni"}: ${absence.type}${absence.status === "Zatraženo" ? " (zahtev)" : ""}`));
      alert(lines.join("\n"));
    };
    cell.addEventListener("click", showDetails);
    cell.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") showDetails(); });
  });
}

function renderAdminTeamCalendar() {
  const monthInput = document.getElementById("teamCalendarMonth");
  const statusInput = document.getElementById("teamCalendarStatus");
  if (!monthInput) return;
  const monthKey = monthInput.value || employeeMonthKey();
  if (!monthInput.value) monthInput.value = monthKey;
  const includeRequests = statusInput?.value === "all";
  renderEmployeeCalendar(monthKey, state.employees || [], "adminTeamCalendar", "adminTeamCalendarSummary", includeRequests);
  const absences = calendarAbsences(monthKey, includeRequests).sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  const hiddenAbsences = (state.employeeAbsences || [])
    .filter((absence) => absence.hidden)
    .filter((absence) => absence.status === "Odobreno" || (includeRequests && absence.status === "Zatraženo"))
    .filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(monthKey)))
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  setText("adminTeamAbsenceCount", `${absences.length} unosa`);
  const target = document.getElementById("adminTeamAbsenceList");
  if (!target) return;
  target.innerHTML = absences.length
    ? absences
        .map((absence) => {
          const employee = employeeById(absence.employeeId);
          const days = workdayKeysBetween(absence.startDate, absence.endDate).length;
          return `
          <div class="setup-item alert-item ${absence.type === "Bolovanje" ? "danger" : absence.status === "Zatraženo" ? "warn" : "ok"}">
            <strong>${days}</strong>
            <span>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${escapeInvoiceText(absence.type)}<br />${formatDate(absence.startDate)} - ${formatDate(absence.endDate)} · ${escapeInvoiceText(absence.status || "Odobreno")}${absence.note ? ` · ${escapeInvoiceText(absence.note)}` : ""}</span>
            <div class="notification-actions">
              <button class="mini-action" data-hide-absence="${escapeInvoiceText(absence.id)}" type="button">Sakrij</button>
              ${absence.type === "Slobodno za prekovremene sate" && absence.status === "Odobreno" ? `<button class="mini-action danger-action" data-cancel-comp-time="${escapeInvoiceText(absence.id)}" type="button">Otkaži odsustvo</button>` : `<button class="mini-action danger-action" data-delete-absence="${escapeInvoiceText(absence.id)}" type="button">Obriši</button>`}
            </div>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema vidljivih odsustava za izabrani mesec.</div>`;
  if (hiddenAbsences.length) {
    target.insertAdjacentHTML("beforeend", `<div class="notification-archive absence-archive">
      <strong>Sakrivena odsustva (${hiddenAbsences.length})</strong>
      ${hiddenAbsences.map((absence) => {
        const employee = employeeById(absence.employeeId);
        return `<div class="setup-item">
          <span>${escapeInvoiceText(employee?.name || "Zaposleni")} · ${escapeInvoiceText(absence.type)}<br />${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}</span>
          <div class="notification-actions">
            <button class="mini-action" data-unhide-absence="${escapeInvoiceText(absence.id)}" type="button">Vrati</button>
            ${absence.type === "Slobodno za prekovremene sate" && absence.status === "Odobreno" ? `<button class="mini-action danger-action" data-cancel-comp-time="${escapeInvoiceText(absence.id)}" type="button">Otkaži odsustvo</button>` : `<button class="mini-action danger-action" data-delete-absence="${escapeInvoiceText(absence.id)}" type="button">Obriši</button>`}
          </div>
        </div>`;
      }).join("")}
    </div>`);
  }
  target.querySelectorAll("[data-hide-absence]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const absence = state.employeeAbsences.find((item) => item.id === button.dataset.hideAbsence);
    if (!absence) return;
    absence.hidden = true;
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Sakriveno", "Odsustvo je sklonjeno iz glavnog kalendara.", "info");
  }));
  target.querySelectorAll("[data-unhide-absence]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const absence = state.employeeAbsences.find((item) => item.id === button.dataset.unhideAbsence);
    if (!absence) return;
    absence.hidden = false;
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
  }));
  target.querySelectorAll("[data-cancel-comp-time]").forEach(button => button.addEventListener("click", () => cancelCompTimeAbsence(button.dataset.cancelCompTime)));
  target.querySelectorAll("[data-delete-absence]").forEach((button) => button.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

    const absence = state.employeeAbsences.find((item) => item.id === button.dataset.deleteAbsence);
    if (!absence || !confirm("Trajno obrisati ovo odsustvo iz evidencije?")) return;
    state.employeeAbsences = state.employeeAbsences.filter((item) => item.id !== absence.id);
    if (!(await confirmAdminSave(_confirmedBefore))) return;
    renderAll();
    showToast("Obrisano", "Odsustvo je uklonjeno iz evidencije.", "ok");
  }));
}

function renderClients() {
  const clients = state.clients.filter(
    (client) =>
      bySearch(client) &&
      (activeFilter === "all" || client.country === activeFilter) &&
      (activeStatusFilter === "all" || client.status === activeStatusFilter)
  );
  setText("clientRowsCount", `${clients.length} klijenata`);
  document.getElementById("clientCards").innerHTML = clients.length
    ? clients
        .map((client) => {
          const endDate = contractEndDate(client);
          const daysLeft = endDate ? daysBetween(currentDateKey(), endDate) : null;
          const contractLabel = endDate ? `do ${formatDate(endDate)}` : "nije unet";
          const contractDownload = client.contractFileData || client.contractFileAvailable
            ? contractDownloadLink(client, "Preuzmi ugovor", "document-link client-contract-download")
            : `<span class="muted">Ugovor nije dodat</span>`;
          const leadStats = clientLeadStats(client);
          const leadClass = leadStats.late ? "danger" : leadStats.open ? "warn" : "ok";
          const archiveLabel = client.status === "Arhiviran" ? "Vrati" : "Arhiva";
          return `
          <tr>
            <td><strong>${escapeInvoiceText(client.name)}</strong><br /><span>${escapeInvoiceText(client.niche)} · ${escapeInvoiceText(client.country)}</span></td>
            <td><strong>${displayPackage(client.package)}</strong><br /><span>${currency.format(client.revenue || 0)}${client.billingFrequency === "once" ? " · jednokratno" : "/mes"}</span></td>
            <td>${formatDate(client.startDate)}<br /><span>${contractLabel}${daysLeft !== null && daysLeft >= 0 && daysLeft <= 30 ? ` · ${daysLeft} dana` : ""}</span><br />${contractDownload}</td>
            <td><span class="status ${statusClass(client)}">${escapeInvoiceText(client.status || "Aktivan")}</span></td>
            <td><span class="status ${leadClass}">${leadStats.contacted}/${leadStats.total}</span><br /><span>${leadStats.open} nov · ${leadStats.late} kasni 48h</span></td>
            <td>${escapeInvoiceText(client.email || client.billingProfile?.email || client.loginEmail || "Nije unet")}</td>
            <td>${escapeInvoiceText(client.contactName || "Nije unet")}<br /><span>${escapeInvoiceText(client.contactPhone || client.whatsapp || "Telefon nije unet")}</span></td>
            <td>
              <div class="row-actions">
                <button class="edit-button" data-edit-client="${escapeInvoiceText(client.id)}" type="button" title="Izmeni klijenta">✎</button>
                <button class="edit-button" data-archive-client="${escapeInvoiceText(client.id)}" type="button" title="${archiveLabel}">${client.status === "Arhiviran" ? "↺" : "A"}</button>
                <button class="edit-button danger-action" data-delete-client="${escapeInvoiceText(client.id)}" type="button" title="Obriši klijenta">×</button>
              </div>
            </td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="8">Nema klijenata za izabrani filter.</td></tr>`;
  bindEditButtons();
}

function renderReports() {
  const clients = visibleClients();
  const monthKey = selectedMonthKey();
  // Invoice roster changes are explicit business actions, never render side effects.
  const invoiceClients = financeClientsForMonth(clients, monthKey);
  const allInvoiceClients = financeClientsForMonth(dashboardFinanceClients(), monthKey);
  const revenueByCountry = groupInvoiceSum(allInvoiceClients, "country", monthKey);
  const revenueByStatus = groupInvoiceSum(allInvoiceClients, "status", monthKey);
  renderBars("countryBars", revenueByCountry, "€");
  renderBars("revenueBars", revenueByStatus, "€");
  setText("invoiceMonthLabel", monthLabel(monthKey));
  renderInvoiceCarryover(dashboardFinanceClients(), monthKey);
  renderInvoiceSummary(allInvoiceClients, monthKey);
  renderMonthlyInvoices(invoiceClients, monthKey);
  renderFinanceHistoryReview(clients, monthKey);
}

function renderFinanceHistoryReview(clients, monthKey) {
  const invoiceGroups = document.getElementById("invoiceStatusGroups");
  if (!invoiceGroups) return;
  let target = document.getElementById("invoiceHistoryReview");
  if (!target) { target = document.createElement("div"); target.id = "invoiceHistoryReview"; invoiceGroups.after(target); }
  const once = financeClientsForMonth(dashboardFinanceClients().filter(client => client.billingOneOff), monthKey);
  const pending = clients.filter(client => client.status === "Arhiviran").flatMap(client => Object.entries(client.invoices || {}).filter(([month, invoice]) => !invoiceHasFinancialHistory(invoice)).map(([month, invoice]) => ({client, month})));
  target.innerHTML = (once.length ? `<details class="invoice-status-group"><summary><strong>Jednokratni računi</strong><span>${once.length} računa</span><b>${currency.format(once.reduce((total, client) => total + invoiceAmount(client, monthKey), 0))}</b></summary><div class="invoice-status-list">${once.map(client => `<div class="setup-item"><strong>${escapeInvoiceText(client.name)}</strong><span>${currency.format(invoiceAmount(client, monthKey))} · Preostalo ${currency.format(invoiceRemainingAmount(client, monthKey))}</span></div>`).join("")}<a href="/billing-invoices?type=once">Otvori jednokratne račune</a></div></details>` : "")
    + (pending.length ? `<details class="invoice-status-group"><summary><strong>Stari nacrti arhiviranih klijenata — za proveru</strong><span>${pending.length} zapisa</span></summary><p>Nisu poslati i nemaju evidenciju izdavanja ili uplate. Sačuvani su i nisu uključeni u dugovanja. Pre promene proveri da li je račun zaista izdat.</p><div class="invoice-status-list">${pending.map(({client, month}) => `<div class="setup-item"><strong>${escapeInvoiceText(client.name)}</strong><span>${escapeInvoiceText(monthLabel(month))} · ${currency.format(invoiceAmount(client, month))}</span></div>`).join("")}</div></details>` : "");
}

function selectedPortalClient() {
  let client = state.clients.find((item) => item.id === selectedPortalClientId);
  if (!client) {
    client = state.clients[0];
    selectedPortalClientId = client?.id || "";
  }
  return client;
}

function portalClientLeads() {
  const client = selectedPortalClient();
  if (!client) return [];
  return state.leads.filter((lead) => lead.clientId ? lead.clientId === client.id : lead.client === client.name);
}

function portalClientTeam() {
  const client = selectedPortalClient();
  if (!client) return [];
  return state.teamMembers.filter((member) => member.clientId ? member.clientId === client.id : member.client === client.name);
}

function renderClientPortal() {
  renderPortalClientOptions();
  const client = selectedPortalClient();
  if (!client) return;
  const leads = portalClientLeads();
  const team = portalClientTeam();
  const won = leads.filter((lead) => isWonClientLeadStatus(lead.status));
  const open = leads.filter((lead) => isOpenClientLeadStatus(lead.status));
  const conversion = leads.length ? Math.round((won.length / leads.length) * 100) : 0;

  setText("portalClientName", client.name);
  setText("portalTotalLeads", leads.length);
  setText("portalWonLeads", won.length);
  setText("portalOpenLeads", open.length);
  setText("portalConversion", `${conversion}%`);
  setText("portalActionCount", `${open.length} otvoreno`);
  setText("portalTeamCount", `${team.length} osoba`);

  renderBars("portalStatusBars", groupCount(leads, "status"), "");
  renderBars("portalSourceBars", groupCount(leads, "source"), "");
  renderPortalActions(open);
  renderPortalLeads(leads);
  renderPortalTeam(team);
  renderPortalResponsibleOptions(team);
}

function renderPortalClientOptions() {
  const select = document.getElementById("portalClientSelect");
  if (!select) return;
  select.innerHTML = state.clients
    .map((client) => `<option value="${escapeInvoiceText(client.id)}" ${client.id === selectedPortalClientId ? "selected" : ""}>${escapeInvoiceText(client.name)}</option>`)
    .join("");
}

function renderPortalResponsibleOptions(team) {
  const select = document.getElementById("portalLeadResponsible");
  if (!select) return;
  const options = team.length ? team.map((member) => member.name) : ["Vlasnik", "Recepcija", "Prodaja"];
  select.innerHTML = options.map((name) => `<option>${escapeInvoiceText(name)}</option>`).join("");
}

function renderPortalActions(leads) {
  document.getElementById("portalActionList").innerHTML = leads.length
    ? leads
        .slice(0, 5)
        .map(
          (lead) => `
          <div class="portal-row">
            <div><strong>${escapeInvoiceText(lead.name)}</strong><span>${escapeInvoiceText(lead.phone)} · ${escapeInvoiceText(lead.source || "Izvor nije unet")} · ${escapeInvoiceText(lead.nextAction || "Pozvati u roku od 1 radnog dana")}</span></div>
            <a class="call-button" href="tel:${normalizePhone(lead.phone)}">Pozovi</a>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Nema otvorenih leadova.</div>`;
}

function renderPortalLeads(leads) {
  document.getElementById("portalLeadCards").innerHTML = leads.length
    ? leads
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((lead) => {
          const phone = normalizePhone(lead.phone);
          const leadDate = new Date(lead.createdAt).toLocaleDateString("sr-Latn-RS");
          return `
          <article class="lead-card portal-lead-card">
            <header>
              <div>
                <h3>${escapeInvoiceText(lead.name)}</h3>
                <p>${escapeInvoiceText(lead.service || "Tip usluge nije unet")} · ${escapeInvoiceText(lead.location || "Lokacija nije uneta")}</p>
              </div>
              <span class="status ${portalLeadStatusClass(lead.status)}">${normalizeLeadStatus(lead.status)}</span>
            </header>
            <div class="lead-details">
              <span>ID ${lead.id.slice(0, 8)}</span>
              <span>${leadDate}</span>
              <span>${escapeInvoiceText(lead.source || "Bez izvora")}</span>
              <span>${currency.format(Number(lead.estimate || 0))}</span>
              <span>${escapeInvoiceText(lead.responsible || "Nije dodeljeno")}</span>
            </div>
            <p>${escapeInvoiceText(lead.note || "Bez napomene.")}</p>
            ${lead.lossReason ? `<p><strong>Razlog gubitka:</strong> ${escapeInvoiceText(lead.lossReason)}</p>` : ""}
            <div class="lead-actions">
              <a class="call-button" href="tel:${phone}">Pozovi</a>
              <button class="secondary-button portal-lead-status" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Kontaktiran" type="button">Kontaktiran</button>
              <button class="secondary-button portal-lead-status" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Zakazan" type="button">Zakazan</button>
              <button class="secondary-button portal-lead-status" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Dobijen" type="button">Dobijen</button>
              <button class="secondary-button portal-lead-status" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Izgubljen" type="button">Izgubljen</button>
            </div>
          </article>`;
        })
        .join("")
    : `<section class="panel empty-state">Još nema leadova za ovog klijenta.</section>`;

  document.querySelectorAll(".portal-lead-status").forEach((button) => {
    button.addEventListener("click", () => updateLeadStatus(button.dataset.leadId, button.dataset.status));
  });
}

function renderPortalTeam(team) {
  document.getElementById("portalTeamList").innerHTML = team.length
    ? team
        .map(
          (member) => `
          <div class="setup-item">
            <strong>${escapeInvoiceText(member.name.slice(0, 1).toUpperCase())}</strong>
            <span>${escapeInvoiceText(member.name)} · ${escapeInvoiceText(member.role)}<br />${escapeInvoiceText(member.phone || "Telefon nije unet")} ${member.email ? `· ${escapeInvoiceText(member.email)}` : ""}</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Dodaj prvu osobu koja će zvati leadove.</div>`;
}

function portalLeadStatusClass(status) {
  const normalized = normalizeLeadStatus(status);
  if (normalized === "Dobijen") return "ok";
  if (normalized === "Novi" || normalized === "Izgubljen") return "danger";
  return "warn";
}

function groupCount(items, key) {
  return items.reduce((acc, item) => {
    const label = item[key] || "Nije uneto";
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});
}

function renderLeadCrm() {
  const leads = state.leads
    .filter((lead) => isLeadVisibleByFilter(lead) && bySearch(lead))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const newLeads = state.leads.filter((lead) => lead.status === "Novi");
  const riskyLeads = newLeads.filter((lead) => leadHoursLeft(lead) <= 4);
  const calledLeads = state.leads.filter((lead) => lead.calledAt);
  const avgResponse = calledLeads.length
    ? calledLeads.reduce((sum, lead) => sum + (new Date(lead.calledAt) - new Date(lead.createdAt)) / 36e5, 0) / calledLeads.length
    : 0;

  setText("newLeadCount", newLeads.length);
  setText("slaRiskCount", riskyLeads.length);
  setText("avgResponseTime", `${avgResponse.toFixed(1)}h`);

  document.getElementById("leadCards").innerHTML = leads
    .map((lead) => {
      const phone = normalizePhone(lead.phone);
      const whatsappText = encodeURIComponent(`Novi lead za ${lead.client}: ${lead.name}, ${lead.phone}, usluga: ${lead.service}.`);
      return `
      <article class="lead-card">
        <header>
          <div>
            <h3>${escapeInvoiceText(lead.name)}</h3>
            <p>${lead.client} · ${escapeInvoiceText(lead.service)}</p>
          </div>
          <span class="status ${leadSlaClass(lead)}">${leadSlaLabel(lead)}</span>
        </header>
        <div class="lead-details">
          <span>${escapeInvoiceText(lead.source)}</span>
          <span>${new Date(lead.createdAt).toLocaleString("sr-Latn-RS", { dateStyle: "short", timeStyle: "short" })}</span>
          <span>${lead.priority} prioritet</span>
        </div>
        <p>${escapeInvoiceText(lead.note || "Bez napomene.")}</p>
        <div class="lead-actions">
          <a class="call-button" href="tel:${phone}">Pozovi</a>
          <a class="whatsapp-button" href="https://wa.me/${phone.replace("+", "")}?text=${whatsappText}" target="_blank" rel="noreferrer">WhatsApp</a>
          <button class="secondary-button lead-status-btn" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Kontaktiran" type="button">Kontaktiran</button>
          <button class="secondary-button lead-status-btn" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Zakazan" type="button">Zakazan</button>
          <button class="secondary-button lead-status-btn" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Dobijen" type="button">Dobijen</button>
          <button class="secondary-button lead-status-btn" data-lead-id="${escapeInvoiceText(lead.id)}" data-status="Izgubljen" type="button">Izgubljen</button>
        </div>
      </article>`;
    })
    .join("");

  document.querySelectorAll(".lead-status-btn").forEach((button) => {
    button.addEventListener("click", () => {
      updateLeadStatus(button.dataset.leadId, button.dataset.status);
    });
  });
}

function groupSum(items, key, value) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + Number(item[value]);
    return acc;
  }, {});
}

function renderBars(target, data, suffix) {
  const targetElement = document.getElementById(target);
  if (!targetElement) return;
  const entries = Object.entries(data);
  const max = Math.max(...entries.map(([, value]) => value), 1);
  targetElement.innerHTML = entries
    .map(([label, value]) => {
      const display = suffix === "€" ? currency.format(value) : value;
      return `
      <div class="bar-row">
        <label><span>${escapeInvoiceText(label)}</span><span>${display}</span></label>
        <div class="bar-track"><span style="width:${(value / max) * 100}%"></span></div>
      </div>`;
    })
    .join("");
}

function setText(id, value) {
  const target = document.getElementById(id);
  if (target) target.textContent = value;
}

function setupOperationalAdminField() {
  const form = document.getElementById("employeeForm");
  if (!form || form.elements.isOperationalAdmin) return;
  const grid = form.querySelector(".form-grid");
  if (!grid) return;
  const label = document.createElement("label");
  label.className = "checkbox-card span-2";
  label.innerHTML = '<input name="isOperationalAdmin" type="checkbox" /><span><strong>Operativni administrator</strong><small>Može da vodi klijente, raspodelu tima, KPI linkove i kalendar, bez pristupa finansijama, platama, backupu i podešavanjima.</small></span>';
  grid.appendChild(label);
}

function applyOperationalAdminAccess() {
  if (!isOperationalAdminSession()) return;
  if (/employees-settings/.test(location.pathname)) { location.replace("employees-overview.html"); return; }
  document.body.classList.add("operational-admin-mode");
  document.querySelectorAll('[data-view="admin"], [data-view="reports"], [href*="employees-settings"], #exportBtn, #backupNowBtn, #employeeProfilePanel, #openEmployeeProfileForm, [data-edit-employee], [data-delete-employee], [data-client-delete], [data-delete-client], [data-remove-client], .client-cost-nav').forEach((item) => { item.hidden = true; });
  document.getElementById("selectedEmployeeSalary")?.closest("article, div")?.setAttribute("hidden", "");
  const protectedClientFields = ["email", "package", "revenue", "invoiceStartMonth", "billingDay", "websitePrice", "hostingPrice", "domainPrice"];
  protectedClientFields.forEach((name) => document.querySelectorAll(`[name="${name}"]`).forEach((input) => {
    const label = input.closest("label");
    if (label) label.hidden = true;
    input.disabled = true;
  }));
  document.querySelectorAll('[data-employee-section="settings"], #employeeForm').forEach((item) => { item.hidden = true; });
  const allowedOperationalForms = new Set(["employeeActivityForm", "employeeWorkForm", "employeeAbsenceForm", "employeeLateForm"]);
  document.querySelectorAll("#employees form").forEach((form) => {
    if (allowedOperationalForms.has(form.id)) return;
    form.hidden = true;
    form.closest(".panel")?.classList.add("operational-panel-hidden");
  });
  const topActions = document.querySelector(".top-actions");
  if (topActions && !document.getElementById("operationalAdminBadge")) {
    const badge = document.createElement("span");
    badge.id = "operationalAdminBadge";
    badge.className = "status info";
    badge.textContent = "Operativni administrator";
    topActions.prepend(badge);
  }
  if (topActions && !document.getElementById("backToTeamHub")) {
    const backLink = document.createElement("a");
    backLink.id = "backToTeamHub";
    backLink.className = "secondary-button operational-back-link";
    backLink.href = "/employee-login.html";
    backLink.textContent = "← Team Hub";
    topActions.prepend(backLink);
  }
  const activeView = document.body.dataset.activeView;
  if (!activeView || activeView === "admin" || activeView === "reports") setActiveView("clients", false);
  setText("pageTitle", document.body.dataset.activeView === "calendar" ? "Kalendar" : document.body.dataset.activeView === "employees" ? "Tim · pregled" : "Klijenti");
}

// Keep hash-based forms in the same document on clean-URL deployments.
// Local file demos retain their .html links.
document.addEventListener("click", (event) => {
  if (!/^https?:$/.test(location.protocol)) return;
  const anchor = event.target?.closest?.("a[href]");
  if (!anchor) return;
  const target = new URL(anchor.href, location.href);
  if (target.origin !== location.origin || !target.pathname.endsWith(".html")) return;
  target.pathname = target.pathname === "/index.html" ? "/" : target.pathname.slice(0, -5);
  anchor.href = target.href;
}, true);

function renderCurrentAdminView() {
  if (!onlineHydrationComplete && location.protocol !== "file:") return;
  const view = document.querySelector(".view.active")?.id;
  const root = document.getElementById(view);
  const viewKey = view === "employees" ? JSON.stringify([view, location.pathname, root?.dataset.employeeSection, root?.dataset.workEntrySubsection, selectedEmployeeId]) : view;
  const stamp = `${adminRenderRevision}:${currentDateKey()}`;
  if (!view || adminRenderedViews.get(viewKey) === stamp) return;
  withAdminRenderCache(() => {
    if (view === "admin") renderAdminPanel();
    else if (view === "clients") renderClients();
    else if (view === "leadCrm") renderLeadCrm();
    else if (view === "employees") renderEmployees();
    else if (view === "calendar") renderAdminTeamCalendar();
    else if (view === "reports") renderReports();
    else if (view === "clientPortal") renderClientPortal();
    else if (view === "clientCosts") window.dispatchEvent(new Event("marketizo-cost-data-ready"));
    adminRenderedViews.set(viewKey, stamp);
  });
  window.MarketizoDashboardHelp?.refresh();
}

function renderAll(options = {}) {
  if (!onlineHydrationComplete && location.protocol !== "file:") return;
  adminRenderRevision += 1;
  withAdminRenderCache(() => {
    setupOperationalAdminField();
    const notificationCount = (state.notifications || []).length;
    generateSystemNotifications();
    if (options.cacheNotifications !== false && (state.notifications || []).length !== notificationCount) saveState({ remote: false });
    renderPendingAdminRequests();
    renderLeadClientOptions();
    renderCurrentAdminView();
    applyOperationalAdminAccess();
    window.MarketizoDashboardHelp?.refresh();
  });
}

document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const viewName = button.dataset.view;
    const currentFile = location.pathname.split("/").pop().replace(/\.html$/, "");
    if ((currentFile.startsWith("employees-") || currentFile === "employee-profile") && viewName === "employees" && currentFile !== "employees-overview") { location.href = "employees-overview.html"; return; }
    if ((currentFile.startsWith("employees-") || currentFile === "employee-profile") && viewName !== "employees") {
      location.href = `index.html#${viewName}`;
      return;
    }
    setActiveView(viewName, true);
  });
});

function setActiveView(viewName, updateUrl = false) {
  const button = document.querySelector(`.nav-item[data-view="${viewName}"]`);
  const view = document.getElementById(viewName);
  if (!button || !view) return;
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
  document.querySelectorAll(".view").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  view.classList.add("active");
  document.body.dataset.activeView = viewName;
  if (viewName === "admin") {
    monthFilter = currentMonthKey();
    const dashboardMonth = document.getElementById("monthFilter");
    const invoiceMonth = document.getElementById("invoiceMonthFilter");
    if (dashboardMonth) dashboardMonth.value = monthFilter;
    if (invoiceMonth) invoiceMonth.value = monthFilter;
  }
  const employeeTitles = { "employees-overview": "Pregled tima", "employee-profile": "Lična karta", "employees-absences": "Odmori i kalendar", "employees-recognitions": "1:1 sastanci", "employees-ratings": "Učinak i ciljevi", "employees-goals": "Aktivnosti", "employees-settings": "Podešavanja" };
  const routeFile = location.pathname.split("/").pop().replace(/\.html$/, "");
  setText("pageTitle", viewName === "employees" ? employeeTitles[routeFile] || button.textContent : button.textContent);
  updateContextActions(viewName);
  if (updateUrl && !location.pathname.split("/").pop().startsWith("employees-")) {
    if (location.hash !== `#${viewName}`) history.pushState(null, "", `#${viewName}`);
  }
  renderCurrentAdminView();
}

function setupFastAdminNavigation() {
  // Employee documents contain older, smaller dashboard markup. Keep their
  // native navigation; enable reuse only in the complete main CRM document.
  if (!document.querySelector(".dashboard-kpis") || !document.getElementById("employeeCompleteHistory") || !document.getElementById("workClientSelect") || !window.MarketizoNavigation?.coreRoute) return;
  const draftForms = new Set(["employeeWorkForm", "employeeAbsenceForm", "employeeLateForm"]);
  const editableFields = (form) => [...form.elements].filter((field) => field.name && !["file", "password", "submit", "button", "reset"].includes(field.type));
  const rememberDrafts = () => [...draftForms].flatMap((id) => {
    const form = document.getElementById(id);
    return form?.dataset.navigationDirty === "true" ? [{ form, fields: editableFields(form).map((field) => ({ field, value: field.value, checked: field.checked })) }] : [];
  });
  const restoreDrafts = (drafts) => {
    drafts.forEach(({ form, fields }) => {
      fields.forEach(({ field, value, checked }) => { field.value = value; if (["checkbox", "radio"].includes(field.type)) field.checked = checked; });
      form.dataset.navigationDirty = "true";
    });
    if (drafts.some(({ form }) => form.id === "employeeWorkForm")) updateEmployeeMonthlyPreview();
  };
  const navigate = (destination, mode = "push") => {
    const target = new URL(destination, location.href);
    const route = window.MarketizoNavigation.coreRoute(target.pathname, target.hash);
    if (target.origin !== location.origin || !route || [...target.searchParams.keys()].some((key) => key !== "employee") || !onlineHydrationComplete) return false;
    if (mode === "push" && (adminConfirmedSaveInFlight || document.querySelector("form[data-saving='true']"))) {
      showToast("Čuvanje je u toku", "Sačekaj potvrdu čuvanja pre prelaska na drugu sekciju.", "warn");
      return true;
    }
    const drafts = rememberDrafts();
    if (mode === "push" && target.href !== location.href) history.pushState(null, "", target.pathname + target.search + target.hash);
    document.body.classList.toggle("employee-profile-page", route.profile);
    document.title = route.profile ? "Dosije zaposlenog | Marketizo CRM" : "Agency CRM";
    const employeeRoot = document.getElementById("employees");
    if (route.view === "employees") {
      // These routes share the same DOM panels; a prior route's cached render
      // cannot prove that the currently displayed employee panel is correct.
      for (const key of adminRenderedViews.keys()) if (key.startsWith('["employees",')) adminRenderedViews.delete(key);
      window.activateEmployeeAdminSection?.(route.section, { scroll: false });
      if (route.work) {
        setupWorkEntrySubsections();
        window.activateWorkEntrySubsection?.(route.work);
      } else {
        if (employeeRoot) delete employeeRoot.dataset.workEntrySubsection;
        employeeRoot?.querySelectorAll(".work-entry-subsection-hidden").forEach((panel) => panel.classList.remove("work-entry-subsection-hidden"));
        employeeRoot?.querySelectorAll(".work-entry-grid-empty").forEach((grid) => grid.classList.remove("work-entry-grid-empty"));
      }
    }
    setActiveView(route.view, false);
    if (route.work) window.activateWorkEntrySubsection?.(route.work);
    restoreDrafts(drafts);
    normalizeVisibleLayouts();
    window.dispatchEvent(new Event("marketizo-route-change"));
    if (mode === "push") window.scrollTo({ top: 0, behavior: "auto" });
    return true;
  };
  window.navigateAdminRoute = navigate;
  document.addEventListener("input", (event) => {
    const form = event.target.form;
    if (form && draftForms.has(form.id)) form.dataset.navigationDirty = "true";
  }, true);
  document.addEventListener("change", (event) => {
    const form = event.target.form;
    if (form && draftForms.has(form.id)) form.dataset.navigationDirty = "true";
  }, true);
  document.addEventListener("reset", (event) => {
    if (draftForms.has(event.target.id)) delete event.target.dataset.navigationDirty;
  }, true);
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest?.("a[href]");
    const button = event.target.closest?.(".sidebar .nav-item[data-view]");
    let destination;
    if (anchor && !anchor.hasAttribute("download") && (!anchor.target || anchor.target === "_self")) destination = anchor.href;
    else if (button && ["admin", "clients", "employees", "calendar", "reports"].includes(button.dataset.view)) destination = button.dataset.view === "employees" ? "/employees-overview" : "/#" + button.dataset.view;
    if (destination && navigate(destination)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  window.addEventListener("popstate", () => navigate(location.href, "none"));
  window.addEventListener("hashchange", () => navigate(location.href, "none"));
}

setupFastAdminNavigation();

function activateMainRoute() {
  if (location.hash === "#client-costs") {
    if (/\/(?:employees-|employee-profile)/.test(location.pathname)) { location.replace("index.html#client-costs"); return; }
    document.querySelector(".client-cost-nav")?.click();
    return;
  }
  const currentFile = location.pathname.split("/").pop().replace(/\.html$/, "");
  if (currentFile.startsWith("employees-") || currentFile === "employee-profile") {
    setActiveView("employees");
    if (currentFile === "employee-profile") setText("pageTitle", "Lična karta");
    return;
  }
  const requested = location.hash.replace(/^#/, "").split("/")[0];
  const valid = requested && document.getElementById(requested) && document.querySelector(`.nav-item[data-view="${requested}"]`);
  setActiveView(valid ? requested : "admin");
}

activateMainRoute();
window.addEventListener("hashchange", activateMainRoute);

function updateContextActions(view) {
  const leadButton = document.getElementById("openLeadModal");
  if (leadButton) leadButton.hidden = view !== "leadCrm";
}

document.querySelectorAll(".chip").forEach((button) => {
  button.addEventListener("click", () => {
    if (!button.dataset.filter) return;
    document.querySelectorAll(".chip[data-filter]").forEach((chip) => chip.classList.remove("active"));
    button.classList.add("active");
    activeFilter = button.dataset.filter;
    renderClients();
  });
});

document.querySelectorAll(".chip[data-status-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".chip[data-status-filter]").forEach((chip) => chip.classList.remove("active"));
    button.classList.add("active");
    activeStatusFilter = button.dataset.statusFilter || "all";
    renderClients();
  });
});

document.querySelectorAll(".lead-filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".lead-filter").forEach((chip) => chip.classList.remove("active"));
    button.classList.add("active");
    activeLeadFilter = button.dataset.leadFilter;
    renderLeadCrm();
  });
});

document.querySelectorAll(".portal-tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".portal-tab").forEach((tab) => tab.classList.remove("active"));
    document.querySelectorAll(".portal-view").forEach((view) => view.classList.remove("active"));
    button.classList.add("active");
    document.getElementById(button.dataset.portalTab)?.classList.add("active");
  });
});

document.getElementById("portalClientSelect")?.addEventListener("change", (event) => {
  selectedPortalClientId = event.target.value;
  renderClientPortal();
});

document.getElementById("togglePortalLeadForm")?.addEventListener("click", () => {
  const panel = document.getElementById("portalLeadPanel");
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (!panel.hidden) panel.querySelector("input")?.focus();
});

document.getElementById("searchInput").addEventListener("input", (event) => {
  searchTerm = event.target.value.trim();
  renderAll();
});

document.getElementById("monthFilter")?.addEventListener("input", (event) => {
  monthFilter = event.target.value;
  const invoiceMonth = document.getElementById("invoiceMonthFilter");
  if (invoiceMonth) invoiceMonth.value = monthFilter || currentMonthKey();
  renderAll();
});

document.getElementById("dateFromFilter")?.addEventListener("input", (event) => {
  dateFromFilter = event.target.value;
  renderAll();
});

document.getElementById("dateToFilter")?.addEventListener("input", (event) => {
  dateToFilter = event.target.value;
  renderAll();
});

document.getElementById("countryFilter")?.addEventListener("change", (event) => {
  countryFilter = event.target.value;
  renderAll();
});

document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
  monthFilter = "";
  dateFromFilter = "";
  dateToFilter = "";
  countryFilter = "all";
  document.getElementById("monthFilter").value = "";
  const invoiceMonth = document.getElementById("invoiceMonthFilter");
  if (invoiceMonth) invoiceMonth.value = currentMonthKey();
  document.getElementById("dateFromFilter").value = "";
  document.getElementById("dateToFilter").value = "";
  document.getElementById("countryFilter").value = "all";
  renderAll();
});

document.getElementById("clearDashboardFiltersBtn")?.addEventListener("click", () => {
  searchTerm = "";
  monthFilter = "";
  dateFromFilter = "";
  dateToFilter = "";
  countryFilter = "all";
  document.getElementById("searchInput").value = "";
  document.getElementById("monthFilter").value = "";
  document.getElementById("dateFromFilter").value = "";
  document.getElementById("dateToFilter").value = "";
  document.getElementById("countryFilter").value = "all";
  const invoiceMonth = document.getElementById("invoiceMonthFilter");
  if (invoiceMonth) invoiceMonth.value = currentMonthKey();
  renderAll();
});

["monthFilter", "dateFromFilter", "dateToFilter"].forEach((id) => {
  const input = document.getElementById(id);
  input?.addEventListener("click", () => input.showPicker?.());
});

document.querySelectorAll('input[type="date"], input[type="month"]').forEach((input) => {
  input.addEventListener("click", () => input.showPicker?.());
});

document.getElementById("employeeForm")?.addEventListener("input", (event) => {
  if (["weeklyHours", "startDate"].includes(event.target.name)) updateEmployeeMonthlyPreview();
});

window.addEventListener("storage", (event) => {
  if (event.key !== (window.MarketizoRemote?.storageKey?.() || "marketizoAdminData")) return;
  state = loadState();
  renderAll();
});

document.getElementById("employeeMonthFilter")?.addEventListener("input", (event) => {
  employeeMonthFilter = event.target.value || currentMonthKey();
  renderAll();
  updateEmployeeMonthlyPreview();
});

document.getElementById("employeeStatusFilter")?.addEventListener("change", (event) => {
  employeeStatusFilter = event.target.value;
  renderAll();
});

document.getElementById("employeeWorkPersonFilter")?.addEventListener("change", (event) => {
  employeeWorkPersonFilter = event.target.value;
  renderEmployeeWorkRows(employeeMonthKey());
});

document.getElementById("employeeWorkMonthFilter")?.addEventListener("input", (event) => {
  employeeWorkMonthFilter = event.target.value || employeeMonthKey();
  renderEmployeeWorkRows(employeeMonthKey());
});

document.getElementById("employeeWorkClientFilter")?.addEventListener("change", (event) => {
  employeeWorkClientFilter = event.target.value;
  renderEmployeeWorkRows(employeeMonthKey());
});

document.getElementById("resetEmployeeWorkFilters")?.addEventListener("click", () => {
  employeeWorkPersonFilter = "all";
  employeeWorkMonthFilter = employeeMonthKey();
  employeeWorkClientFilter = "all";
  renderEmployeeWorkRows(employeeMonthKey());
});

document.getElementById("teamCalendarMonth")?.addEventListener("input", () => {
  renderAll();
});

document.getElementById("teamCalendarStatus")?.addEventListener("change", () => {
  renderAll();
});

document.getElementById("newEmployeeBtn")?.addEventListener("click", () => {
  window.location.hash = "employees/overview";
  setActiveView("employees");
  window.setTimeout(() => {
    showEmployeeProfileForm();
  }, 0);
});

document.getElementById("manageSelectedEmployeeBtn")?.addEventListener("click", () => {
  const employee = selectedEmployee();
  if (!employee) {
    alert("Prvo izaberi zaposlenog iz pregleda.");
    return;
  }
  showEmployeeProfileForm(employee);
});

document.getElementById("editSelectedEmployeeBtn")?.addEventListener("click", () => {
  const employee = selectedEmployee();
  if (!employee) return;
  showEmployeeProfileForm(employee);
});

document.getElementById("deleteSelectedEmployeeBtn")?.addEventListener("click", () => {
  const employee = selectedEmployee();
  if (!employee) return;
  deleteEmployee(employee.id);
});

document.getElementById("cancelEmployeeEditBtn")?.addEventListener("click", () => {
  hideEmployeeProfileForm();
});

document.querySelectorAll("[data-go-view]").forEach((element) => {
  element.addEventListener("click", () => setActiveView(element.dataset.goView));
});

document.addEventListener("click", (event) => {
  const shortcut = event.target.closest("[data-go-view]");
  if (!shortcut) return;
  if (shortcut.dataset.selectShortcutEmployee) selectedEmployeeId = shortcut.dataset.selectShortcutEmployee;
  setActiveView(shortcut.dataset.goView);
  renderAll();
});

document.getElementById("employeeForm")?.elements.compensationMonth?.addEventListener("change", (event) => {
  const form = event.target.form;
  const employee = state.employees.find((item) => item.id === form.elements.id.value);
  if (!employee || !event.target.value) return;
  const rate = window.MarketizoCosts.terms(employee, `${event.target.value}-01`);
  form.elements.salary.value = rate.salary;
  form.elements.weeklyHours.value = window.MarketizoCosts.weeklyHours(employee, event.target.value);
  form.elements.costWeeklyHours.value = rate.weeklyHours;
  updateEmployeeMonthlyPreview();
});

document.getElementById("employeeForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const form = event.currentTarget;
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const id = String(formData.get("id") || "");
  const payload = {
    name,
    email: String(formData.get("email") || `${loginSlug(name)}@marketizo.local`).trim().toLowerCase(),
    password: String(formData.get("password") || "").trim(),
    position: formData.get("position"),
    reportingMode: formData.get("reportingMode") === "on_demand" ? "on_demand" : "scheduled",
    startDate: formData.get("startDate"),
    salary: parseNumber(formData.get("salary"), 0),
    weeklyHours: parseNumber(formData.get("weeklyHours"), 38.5),
    openingHourBalance: parseNumber(formData.get("openingHourBalance"), 0),
    openingBalanceMonth: formData.get("openingBalanceMonth") || shiftMonth(currentMonthKey(), -1),
    isLeader: Boolean(form.elements.isLeader?.checked),
    isOperationalAdmin: Boolean(form.elements.isOperationalAdmin?.checked),
    leaderId: formData.get("leaderId") || "",
    vacationDays: parseNumber(formData.get("vacationDays"), 25),
    openingVacationUsed: parseNumber(formData.get("openingVacationUsed"), 0),
    giftDays: parseNumber(formData.get("giftDays"), 1),
    status: ["Aktivan", "Pauza", "Neaktivan"].includes(formData.get("status")) ? formData.get("status") : "Aktivan",
  };
  if (!payload.password) delete payload.password;
  const effectiveMonth = String(formData.get("compensationMonth") || currentMonthKey());
  const costWeeklyHours = parseNumber(formData.get("costWeeklyHours"), payload.weeklyHours);
  if (!/^\d{4}-\d{2}$/.test(effectiveMonth) || costWeeklyHours <= 0) return;
  if (payload.leaderId === id) payload.leaderId = "";
  if (id) {
    const employee = state.employees.find((item) => item.id === id);
    if (!employee) return;
    const rate = window.MarketizoCosts.terms(employee, `${effectiveMonth}-01`);
    const changed = payload.salary !== Number(employee.salary || 0) || payload.weeklyHours !== Number(employee.weeklyHours ?? 38.5) || costWeeklyHours !== rate.weeklyHours || effectiveMonth !== currentMonthKey();
    if (changed) {
      employee.salaryByMonth = { ...(employee.salaryByMonth || {}) };
      employee.weeklyHoursByMonth = { ...(employee.weeklyHoursByMonth || {}) };
      employee.costWeeklyHoursByMonth = { ...(employee.costWeeklyHoursByMonth || {}) };
      // Anchor today's terms before a past/future edit so other periods stay stable.
      if (effectiveMonth !== currentMonthKey()) {
        employee.salaryByMonth[currentMonthKey()] ??= Number(employee.salary || 0);
        employee.weeklyHoursByMonth[currentMonthKey()] ??= Number(employee.weeklyHours ?? 38.5);
        employee.costWeeklyHoursByMonth[currentMonthKey()] ??= window.MarketizoCosts.terms(employee, currentDateKey()).weeklyHours;
      }
      employee.salaryByMonth[effectiveMonth] = payload.salary;
      employee.weeklyHoursByMonth[effectiveMonth] = payload.weeklyHours;
      employee.costWeeklyHoursByMonth[effectiveMonth] = costWeeklyHours;
      payload.salary = window.MarketizoCosts.monthlyValue(employee.salaryByMonth, currentMonthKey()) ?? employee.salary;
      payload.weeklyHours = window.MarketizoCosts.weeklyHours(employee, currentMonthKey());
    }
    Object.assign(employee, payload);
    if (!employee.isLeader) {
      state.employees.forEach((item) => {
        if (item.leaderId === employee.id) item.leaderId = "";
      });
    }
    selectedEmployeeId = employee.id;
  } else {
    const fingerprint = JSON.stringify([payload,effectiveMonth,costWeeklyHours]);
    if (form.dataset.pendingEmployeeFingerprint !== fingerprint) { form.dataset.pendingEmployeeId = crypto.randomUUID(); form.dataset.pendingEmployeeFingerprint = fingerprint; }
    const employee = { id: form.dataset.pendingEmployeeId, ...payload, salaryByMonth: { [effectiveMonth]: payload.salary }, weeklyHoursByMonth: { [effectiveMonth]: payload.weeklyHours }, costWeeklyHoursByMonth: { [effectiveMonth]: costWeeklyHours } };
    state.employees.unshift(employee);
    selectedEmployeeId = employee.id;
  }
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  delete form.dataset.pendingEmployeeId;
  delete form.dataset.pendingEmployeeFingerprint;
  form.reset();
  form.elements.id.value = "";
  form.elements.password.value = "";
  form.elements.weeklyHours.value = 38.5;
  form.elements.openingHourBalance.value = 0;
  form.elements.openingBalanceMonth.value = shiftMonth(currentMonthKey(), -1);
  form.elements.isLeader.checked = false;
  if (form.elements.isOperationalAdmin) form.elements.isOperationalAdmin.checked = false;
  form.elements.leaderId.value = "";
  form.elements.vacationDays.value = 25;
  form.elements.openingVacationUsed.value = 0;
  form.elements.giftDays.value = 1;
  hideEmployeeProfileForm();
  renderAll();
  showToast("Sačuvano", `${name} je sačuvan u zaposlenima.`, "ok");
});

document.getElementById("employeeAbsenceForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const startDate = String(formData.get("startDate") || "");
  const endDate = String(formData.get("endDate") || startDate);
  const employeeId = formData.get("employeeId");
  if (!employeeId) {
    alert("Izaberi zaposlenog za ovaj unos.");
    return;
  }
  const absence = {
    id: confirmedFormRecordId(_confirmedTarget),
    employeeId,
    type: formData.get("type"),
    startDate: startDate <= endDate ? startDate : endDate,
    endDate: endDate >= startDate ? endDate : startDate,
    note: formData.get("note"),
    status: "Odobreno",
    approvedAt: new Date().toISOString(),
    approvedBy: "Admin",
  };
  if (absence.type === "Slobodno za prekovremene sate" && !confirmCompTimeAbsence(absence)) return;
  addConfirmedRecord(state.employeeAbsences, absence);
  selectedEmployeeId = employeeId;
  notifyOnce({
    key: `absence-admin-added-${absence.id}`,
    scope: "employee",
    targetId: employeeId,
    type: "ok",
    title: "Odsustvo je upisano",
    message: `${absence.type} od ${formatDate(absence.startDate)} do ${formatDate(absence.endDate)} je upisan u kalendar.`,
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  renderAll();
  showToast("Sačuvano", "Odsustvo je upisano i zaposlenom je poslato obaveštenje.", "ok");
});

document.getElementById("employeeWorkForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving) return;
  const formData = new FormData(form);
  const employeeId = formData.get("employeeId");
  const date = formData.get("date");
  const activity = (state.employeeActivities || []).find((item) => item.id === formData.get("activityId"));
  const client = (state.clients || []).find((item) => item.id === formData.get("clientId") && item.status === "Aktivan");
  const minutes = Math.max(1, parseNumber(formData.get("minutes"), 0));
  if (!employeeId) {
    alert("Izaberi zaposlenog za ovaj unos.");
    return;
  }
  if (!activity) {
    alert("Izaberi aktivnost. Admin mora prvo da doda ponuđene aktivnosti.");
    return;
  }
  const isInternal = String(activity.category || "").trim().toLowerCase() === "interno";
  if (!isInternal && !client) {
    alert("Izaberi aktivnog klijenta za ovu aktivnost.");
    return;
  }
  if (["ostalo", "druge aktivnosti"].includes(String(activity.category || "Ostalo").trim().toLowerCase()) && !String(formData.get("note") || "").trim()) {
    alert("Za Druge aktivnosti obavezno ukratko opiši šta si radio/la.");
    return;
  }
  let production;
  try { production = window.MarketizoProduction?.read(form); } catch(error) { alert(error.message); return; }
  const fingerprint = JSON.stringify([employeeId,date,activity.id,client?.id || "",minutes,formData.get("note"),production||null]);
  if (form.dataset.pendingWorkFingerprint !== fingerprint) {
    form.dataset.pendingWorkId = crypto.randomUUID();
    form.dataset.pendingWorkFingerprint = fingerprint;
  }
  const workLog = {
    ...(production ? {production} : {}),
    id: form.dataset.pendingWorkId,
    employeeId,
    date,
    hours: Math.round((minutes / 60) * 10000) / 10000,
    minutes,
    activityId: activity.id,
    activityName: activity.name,
    activityCategory: activity.category || "Ostalo",
    clientId: isInternal ? "" : client.id,
    clientName: isInternal ? "" : client.name,
    type: "Rad",
    note: formData.get("note"),
    locked: true,
    submittedAt: new Date().toISOString(),
  };
  form.dataset.saving = "true";
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Čuvanje...";
  }
  let saveResult = { ok: false, error: "Online čuvanje nije uspelo." };
  try {
    saveResult = await window.MarketizoRemote.postWorkLog(workLog);
  } catch (error) {
    saveResult = { ok: false, error: error?.message || "Online čuvanje nije uspelo." };
  }
  delete form.dataset.saving;
  if (submitButton) {
    submitButton.disabled = false;
    submitButton.textContent = "Dodaj sate";
  }
  if (!saveResult.ok) {
    alert(saveResult.error || "Aktivnost nije sačuvana. Pokušaj ponovo.");
    return;
  }
  if (!state.employeeWorkLogs.some(item => item.id === workLog.id)) state.employeeWorkLogs.unshift(workLog);
  window.MarketizoRemote?.adoptBaseline?.(state);
  delete form.dataset.pendingWorkId;
  delete form.dataset.pendingWorkFingerprint;
  selectedEmployeeId = employeeId;
  saveState({ remote: false });
  const employee = state.employees.find((item) => item.id === employeeId);
  const weeklyHours = Number(employeeWeeklyHoursForMonth(employee, date.slice(0, 7), 0));
  const dailyTarget = isAustrianWorkingDay(date) ? scheduledMinutesForDate(weeklyHours, date) : 0;
  const dailyMinutes = state.employeeWorkLogs
    .filter((item) => item.employeeId === employeeId && item.date === date)
    .reduce((sum, item) => sum + Number(item.minutes || Math.round(Number(item.hours || 0) * 60)), 0);
  if (dailyTarget > 0 && dailyMinutes < dailyTarget) {
    alert(`Aktivnost je sačuvana. Danas je upisano ${dailyMinutes} min. Nedostaje još ${dailyTarget - dailyMinutes} min aktivnosti do dnevne kvote od ${dailyTarget} min.`);
  } else if (dailyTarget > 0) {
    alert(`Aktivnost je sačuvana. Dnevna kvota je ispunjena: ${dailyMinutes}/${dailyTarget} min.`);
  }
  form.reset();
  form.elements.date.value = currentDateKey();
  form.elements.minutes.value = 60;
  renderAll();
  showToast("Sačuvano", "Sati su upisani za izabranog zaposlenog.", "ok");
});

document.getElementById("employeeActivityForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving) return;
  const formData = new FormData(form);
  const name = String(formData.get("activityName") || "").trim();
  const selectedCategory = String(formData.get("category") || "").trim();
  const category = selectedCategory === "__new__"
    ? String(formData.get("newCategory") || "").trim()
    : selectedCategory;
  if (!name || !category) return;
  if (!window.MarketizoRemote?.addActivity) {
    showToast("Nije sačuvano", "Osveži stranicu da se učita nova verzija forme.", "warn");
    return;
  }
  const fingerprint = JSON.stringify([name, category]);
  if (form.dataset.pendingActivityFingerprint !== fingerprint) {
    form.dataset.pendingActivityId = crypto.randomUUID();
    form.dataset.pendingActivityFingerprint = fingerprint;
  }
  const activity = { id: form.dataset.pendingActivityId, name, category };
  form.dataset.saving = "true";
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  try {
    const result = await window.MarketizoRemote.addActivity(activity);
    if (!result?.ok || !result.activity?.id || !Array.isArray(result.activities)) {
      throw new Error(result?.error || "Online čuvanje nije potvrđeno.");
    }
    // Only the catalog changes locally. Employee hours and balances never roll back.
    state.employeeActivities = result.activities;
    state.employeeActivityCategoryMap = { ...(state.employeeActivityCategoryMap || {}), [result.activity.name]: result.activity.category };
    state.employeeActivityCategories = [...new Set([...(state.employeeActivityCategories || []), result.activity.category])];
    saveState({ remote: false });
    delete form.dataset.pendingActivityId;
    delete form.dataset.pendingActivityFingerprint;
    form.reset();
    const newCategoryInput = form.querySelector('[name="newCategory"]');
    if (newCategoryInput) { newCategoryInput.hidden = true; newCategoryInput.required = false; }
    renderAll();
    showToast("Sačuvano", "Aktivnost je dostupna zaposlenima.", "ok");
  } catch (error) {
    showToast("Nije sačuvano", error?.message || "Pokušaj ponovo. Unos je zadržan.", "warn");
  } finally {
    delete form.dataset.saving;
    if (submitButton) submitButton.disabled = false;
  }
});

document.getElementById("employeeLateForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const employeeId = formData.get("employeeId");
  if (!employeeId) {
    alert("Izaberi zaposlenog za ovaj unos.");
    return;
  }
  const minutes = parseNumber(formData.get("minutes"), 0);
  const penaltyMinutes = Math.max(15, minutes);
  const record = {
    id: confirmedFormRecordId(_confirmedTarget),
    employeeId,
    date: formData.get("date"),
    minutes,
    penaltyMinutes,
    reason: formData.get("reason"),
    acknowledgedAt: "",
    createdAt: new Date().toISOString(),
  };
  addConfirmedRecord(state.employeeLateRecords, record);
  selectedEmployeeId = employeeId;
  notifyOnce({
    key: `late-record-${record.id}`,
    scope: "employee",
    targetId: record.employeeId,
    type: "warn",
    title: "Upisano kašnjenje",
    message: `${record.minutes} minuta · odbija se ${record.penaltyMinutes} minuta · ${formatDate(record.date)} · ${record.reason}.`,
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  _confirmedTarget.elements.date.value = currentDateKey();
  _confirmedTarget.elements.minutes.value = 10;
  renderAll();
  showToast("Sačuvano", `Kašnjenje je upisano. Odbija se ${penaltyMinutes} minuta.`, "warn");
});

document.getElementById("employeeGoalForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const employeeId = formData.get("employeeId");
  if (!employeeId) {
    alert("Izaberi zaposlenog za ovaj unos.");
    return;
  }
  const title = String(formData.get("title") || "").trim();
  const recordId = confirmedFormRecordId(_confirmedTarget);
  const duplicate = (state.employeeGoals || []).some((item) => item.id !== recordId && item.employeeId === employeeId && String(item.title || "").trim().toLowerCase() === title.toLowerCase() && item.startDate === formData.get("startDate") && item.endDate === formData.get("endDate"));
  if (duplicate) {
    showToast("Već postoji", "Isti cilj je već dodat zaposlenom.", "warn");
    return;
  }
  const goal = {
    id: recordId,
    employeeId,
    title,
    target: formData.get("target"),
    category: formData.get("category") || "Razvoj",
    completedDate: formData.get("status") === "Završeno" ? currentDateKey() : "",
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    progress: Number(formData.get("progress") || 0),
    status: formData.get("status"),
    note: "",
  };
  addConfirmedRecord(state.employeeGoals, goal);
  selectedEmployeeId = employeeId;
  notifyOnce({
    key: `goal-created-${goal.id}`,
    scope: "employee",
    targetId: goal.employeeId,
    type: "info",
    title: "Dodat ti je cilj",
    message: `${goal.title}: ${goal.target || "bez dodatnog opisa"} · rok ${formatDate(goal.endDate)}.`,
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  _confirmedTarget.elements.startDate.value = currentDateKey();
  _confirmedTarget.elements.endDate.value = currentDateKey();
  _confirmedTarget.elements.progress.value = 0;
  renderAll();
  showToast("Sačuvano", "Cilj je dodat zaposlenom.", "ok");
});

document.getElementById("employeeOneOnOneForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const employeeId = formData.get("employeeId");
  if (!employeeId) {
    alert("Izaberi zaposlenog za ovaj unos.");
    return;
  }
  const date = String(formData.get("date") || currentDateKey());
  const structuredAnswers = oneOnOneQuestions.map((question, index) => ({ question, answer: String(formData.get(`oneOnOneAnswer${index}`) || "").trim() }));
  const note = {
    id: confirmedFormRecordId(_confirmedTarget),
    employeeId,
    date,
    title: `1:1 · ${formatDate(date)}`,
    note: structuredAnswers.map(({ question, answer }) => `${question}\n${answer}`).join("\n\n"),
    createdBy: "Admin",
    visibleToEmployee: true,
  };
  addConfirmedRecord(state.employeeOneOnOnes, note);
  selectedEmployeeId = employeeId;
  notifyOnce({
    key: `one-on-one-${note.id}`,
    scope: "employee",
    targetId: note.employeeId,
    type: "info",
    title: "Nova 1:1 beleška",
    message: `${note.title} · ${formatDate(note.date)}`,
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  _confirmedTarget.elements.date.value = currentDateKey();
  renderAll();
  showToast("Sačuvano", "1:1 beleška je sačuvana.", "ok");
});

document.getElementById("companyPlanForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const plan = {
    id: confirmedFormRecordId(_confirmedTarget),
    date: formData.get("date"),
    type: formData.get("type"),
    title: formData.get("title"),
    note: formData.get("note"),
    createdAt: new Date().toISOString(),
  };
  addConfirmedRecord(state.companyPlans, plan);
  state.employees.forEach((employee) => {
    notifyOnce({
      key: `company-plan-${plan.id}-${employee.id}`,
      scope: "employee",
      targetId: employee.id,
      type: "info",
      title: "Novi plan firme",
      message: `${plan.type}: ${plan.title} · ${formatDate(plan.date)}`,
    });
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  _confirmedTarget.elements.date.value = currentDateKey();
  renderAll();
  showToast("Sačuvano", "Plan firme je dodat i vidljiv zaposlenima.", "ok");
});

document.getElementById("openClientModal").addEventListener("click", () => {
  setActiveView("clients");
  const panel = document.getElementById("clientAddPanel");
  if (panel) panel.hidden = false;
  const firstInput = document.querySelector('#adminClientForm input[name="name"]');
  firstInput?.scrollIntoView({ behavior: "smooth", block: "center" });
  firstInput?.focus();
});

function workLogClientLabel(log) { return (state.clients || []).find(client => client.id === log.clientId)?.clickupName || log.clientName || "Bez klijenta"; }
function workClientLabel(client) { return String(client?.clickupName || client?.name || "").trim(); }
function billingProfileFromForm(data) {
  if (typeof data.has!=="function" || !data.has("billing_street")) return {};
  const billingProfile={};for(const key of ["street","postalCode","city","vatId","taxMode","taxNote"]){billingProfile[key]=String(data.get("billing_"+key)||"").normalize("NFC").trim();}
  if(billingProfile.taxMode==="exempt"&&data.get("billing_taxFreeMode")==="reverse-charge")billingProfile.taxMode="reverse-charge";
  if(billingProfile.taxMode==="standard20")billingProfile.taxNote="";
  const shared=clientBillingDefaults({name:data.get("name"),billingName:data.get("billingDifferentName")==="on"?String(data.get("billingName")||"").trim():"",country:data.get("country"),email:String(data.get("email")||"").trim().toLowerCase()});
  billingProfile.legalName=String(shared.legalName||"").trim();billingProfile.country=String(shared.country||"");billingProfile.email=String(shared.email||"").trim().toLowerCase();billingProfile.vatId=billingProfile.vatId.replace(/\s/g,"").toUpperCase();billingProfile.confirmed=data.get("billing_confirmed")==="on";
  const routing={};if(data.has("billingRecipientId")){routing.billingRecipientId=String(data.get("billingRecipientId")||"");routing.billingGroupId=String(data.get("billingGroupId")||"");routing.billingName=data.get("billingDifferentName")==="on"?String(data.get("billingName")||"").trim():"";}
  return {billingProfile,...routing,...(data.has("clickupName")?{clickupName:String(data.get("clickupName")||"").trim()}:{}),...(data.has("paymentPayerNames")?{paymentPayerNames:[...new Set(String(data.get("paymentPayerNames")||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]}:{})};
}
function refreshBillingRouting(form,client){
 if(!form.elements.billingRecipientId)return;
 const id=client?.id||form.elements.id?.value||"",all=(state.clients||[]).filter(c=>c.status!=="Arhiviran");
 for(const key of ["billingRecipientId","billingGroupId"]){const field=form.elements[key];if(!field)continue;const value=client?String(client[key]||""):field.value;field.replaceChildren(new Option(key==="billingRecipientId"?"Sam klijent":"Ne — poseban račun","") ,...all.filter(c=>key==="billingGroupId"||c.id!==id).map(c=>new Option(key==="billingGroupId"?(c.id===id?"Nosilac zajedničkog računa":"Zajedno sa "+c.name):c.name,c.id)));field.value=value;}
 if(client){form.elements.clickupName.value=client.clickupName||"";form.elements.paymentPayerNames.value=(client.paymentPayerNames||[]).join("\n");form.elements.billingName.value=client.billingName||"";form.elements.billingDifferentName.checked=!!client.billingName;}
 form.dispatchEvent(new Event("billing-routing-refresh"));
}
function setupClientBillingFields(){
  if(typeof getAdminSession === "function" && getAdminSession()?.role === "operational-admin")return;
  for(const id of ["adminClientForm","editClientForm"]){const form=document.getElementById(id);if(!form||form.querySelector('[name="billing_street"]'))continue;
    const frequencyLabel=document.createElement("label");frequencyLabel.textContent="Izdavanje računa";const frequency=document.createElement("select");frequency.name="billingFrequency";frequency.required=true;frequency.append(new Option("Mesečno","monthly"),new Option("Jednokratno — jedan račun","once"));frequencyLabel.append(frequency);const priceLabel=form.querySelector('[name="revenue"]')?.closest("label");if(priceLabel){priceLabel.parentNode.insertBefore(frequencyLabel,priceLabel);const caption=[...priceLabel.childNodes].find(node=>node.nodeType===3);if(caption)caption.textContent="Cena netto (€)";}else form.append(frequencyLabel);
    const workLabel=document.createElement("label");workLabel.textContent="Naziv klijenta u ClickUp-u";const workInput=document.createElement("input");workInput.name="clickupName";workInput.maxLength=180;workInput.placeholder="Tačan naziv iz raspodele klijenata";workLabel.append(workInput);const nameLabel=form.elements.name?.closest("label");if(nameLabel)nameLabel.after(workLabel);else form.append(workLabel);
    const section=document.createElement("details");section.className="billing-client-profile";section.style.gridColumn="1 / -1";
    const summary=document.createElement("summary");summary.textContent="Podaci za račune";section.append(summary);
    const info=document.createElement("p");info.textContent="Za običan račun koristimo gornje podatke. Ako druga firma prima račun ili više projekata ide na jedan račun, izaberi to ovde.";section.append(info);
    const payerLabel=document.createElement("label");payerLabel.textContent="Ime / naziv uplatioca (jedan po redu)";const payer=document.createElement("textarea");payer.name="paymentPayerNames";payer.maxLength=2000;payer.rows=2;payer.placeholder="Naziv sa bankarske uplate";payerLabel.append(payer);section.append(payerLabel);
    for(const [name,label]of [["billingRecipientId","Firma koja prima račun"],["billingGroupId","Zajednički račun"]]){const holder=document.createElement("label");holder.textContent=label;const select=document.createElement("select");select.name=name;holder.append(select);section.append(holder);select.addEventListener("focus",()=>refreshBillingRouting(form));select.addEventListener("change",()=>form.dispatchEvent(new Event("billing-routing-refresh")));}
    const different=document.createElement("label"),differentInput=document.createElement("input");differentInput.type="checkbox";differentInput.name="billingDifferentName";different.append(differentInput,document.createTextNode("Naziv firme na računu se razlikuje od naziva projekta"));section.append(different);
    const legalHolder=document.createElement("label");legalHolder.textContent="Naziv firme na računu";const legal=document.createElement("input");legal.name="billingName";legal.maxLength=180;legalHolder.append(legal);section.append(legalHolder);
    form.addEventListener("billing-routing-refresh",()=>{const id=form.elements.id?.value||"",shared=form.elements.billingRecipientId.value||form.elements.billingGroupId.value&&form.elements.billingGroupId.value!==id;different.hidden=!!shared;legalHolder.hidden=!!shared||!differentInput.checked;legal.required=!legalHolder.hidden;section.querySelectorAll('[name^="billing_"]').forEach(input=>{const label=input.closest("label");if(label)label.hidden=!!shared;});});differentInput.addEventListener("change",()=>form.dispatchEvent(new Event("billing-routing-refresh")));
    const freeMode=document.createElement("input");freeMode.type="hidden";freeMode.name="billing_taxFreeMode";freeMode.value="exempt";section.append(freeMode);
    for(const [key,label]of [["street","Ulica i broj"],["postalCode","Poštanski broj"],["city","Grad"],["vatId","UID / PDV broj"],["taxMode","Porez"],["taxNote","Osnov za račun bez poreza"],["confirmed","Potvrđujem podatke i poreski tretman"]]){
      const holder=document.createElement("label");holder.textContent=label;let input;
      if(key==="taxMode"){input=document.createElement("select");for(const [v,t]of [["standard20","Sa porezom (20%)"],["exempt","Bez poreza"]])input.append(new Option(t,v));}
      else{input=document.createElement("input");input.type=key==="confirmed"?"checkbox":key==="email"?"email":"text";input.maxLength=key==="taxNote"?500:key==="email"?254:180;}
      input.name="billing_"+key;holder.append(input);section.append(holder);
    }const submit=form.querySelector('button[type="submit"], button:not([type])');let anchor=submit;while(anchor?.parentElement&&anchor.parentElement!==form)anchor=anchor.parentElement;form.insertBefore(section,anchor?.parentElement===form?anchor:null);
    const note=form.elements.billing_taxNote?.closest("label");const updateTaxNote=()=>{const ownId=form.elements.id?.value||'';const shared=!!(form.elements.billingRecipientId.value||form.elements.billingGroupId.value&&form.elements.billingGroupId.value!==ownId);if(note)note.hidden=shared||!['reverse-charge','exempt'].includes(form.elements.billing_taxMode.value);};form.elements.billing_taxMode.addEventListener("change",updateTaxNote);section.addEventListener("toggle",updateTaxNote);form.addEventListener("billing-routing-refresh",updateTaxNote);updateTaxNote();
    form.addEventListener("input",e=>{if(["name","country","email"].includes(e.target.name)||e.target.name?.startsWith("billing")&&e.target.name!=="billing_confirmed")form.elements.billing_confirmed.checked=false;});
    refreshBillingRouting(form);
  }
}
setupClientBillingFields();

document.getElementById("adminClientForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const form = _confirmedTarget;
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const duplicate = state.clients.some((item) => String(item.name || "").trim().toLowerCase() === name.toLowerCase());
  if (duplicate) {
    showToast("Klijent već postoji", "Proveri naziv ili e-mail pre novog unosa.", "warn");
    return;
  }
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton?.disabled) return;
  if (submitButton) submitButton.disabled = true;
  form.dataset.saving = "true";
  adminConfirmedSaveInFlight = true;
  try {
  const fingerprint = JSON.stringify(Array.from(formData.entries(), ([key, value]) => [key, value && typeof value === "object" ? [value.name, value.size, value.lastModified] : value]));
  if (form.dataset.retryFingerprint !== fingerprint) {
    form.dataset.retryFingerprint = fingerprint;
    form.dataset.retryId = crypto.randomUUID();
  }
  const values = packageValues(formData.get("package"), formData.get("revenue"), formData.get("contractMonths"));
  const contractFile = formData.get("contractFile");
  const invoiceStatus = "Nije poslat";
  const paymentStatus = "Nije plaćeno";
  const paymentMethod = "Firma";
  const startDate = String(formData.get("startDate") || "");
  const invoiceStartMonth = String(formData.get("invoiceStartMonth") || startDate.slice(0, 7) || selectedMonthKey());
  state.clients.unshift({
    id: form.dataset.retryId,
    name,
    ...(typeof billingProfileFromForm === "function" ? billingProfileFromForm(formData) : {}),
    ...(typeof formData.has === "function" && formData.has("billingFrequency") ? {billingFrequency:formData.get("billingFrequency")==="once"?"once":"monthly"} : {}),
    niche: formData.get("niche"),
    country: formData.get("country"),
    status: formData.get("status"),
    revenue: values.revenue,
    leads: 0,
    cpl: 0,
    owner: "Miljan / Ivana",
    team: "",
    package: values.package,
    contactName: formData.get("contactName"),
    contactPhone: formData.get("contactPhone"),
    email,
    loginEmail: "",
    billingDay: Number(formData.get("billingDay")),
    paymentStatus,
    invoiceStatus,
    paymentMethod,
    invoiceStartMonth,
    invoices: {
      [invoiceStartMonth]: {
        invoiceStatus,
        paymentStatus,
        paymentMethod,
        sentAt: invoiceStatus === "Poslat" ? new Date().toISOString() : "",
        paidAt: paymentStatus === "Plaćeno" ? new Date().toISOString() : "",
      },
    },
    contractMonths: values.contractMonths,
    startDate,
    contractFileName: contractFile?.name || "",
    contractFileData: await readSmallFile(contractFile),
    contractNote: formData.get("contractNote"),
    metaPageId: formData.get("metaPageId"),
    metaFormId: formData.get("metaFormId") || "",
  });
  withLoginDefaults(state.clients[0]);
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  delete form.dataset.retryId;
  delete form.dataset.retryFingerprint;
  form.reset();
  document.getElementById("clientAddPanel")?.setAttribute("hidden", "");
  renderAll();
  showToast("Sačuvano", "Klijent je dodat u bazu.", "ok");
  } catch (error) {
    state = _confirmedBefore;
    showToast("Nije sačuvano", error.message || "Pokušaj ponovo; forma je zadržana.", "warn");
  } finally {
    adminConfirmedSaveInFlight = false;
    delete form.dataset.saving;
    if (submitButton) submitButton.disabled = false;
  }
});

const adminPackageSelect = document.querySelector('#adminClientForm select[name="package"]');
adminPackageSelect?.addEventListener("change", () => {
  const form = document.getElementById("adminClientForm");
  const values = packageValues(adminPackageSelect.value);
  form.elements.revenue.value = values.revenue;
  form.elements.contractMonths.value = values.contractMonths || 3;
});

const editClientModal = document.getElementById("editClientModal");
document.getElementById("closeEditClientModal")?.addEventListener("click", () => editClientModal.close());
document.getElementById("cancelEditClient")?.addEventListener("click", () => editClientModal.close());

document.getElementById("editClientForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  const client = state.clients.find((item) => item.id === formData.get("id"));
  if (!client) return;
  const values = packageValues(formData.get("package"), formData.get("revenue"), formData.get("contractMonths"));
  const contractFile = formData.get("contractFile");
  _confirmedTarget.dataset.saving = "true";
  adminConfirmedSaveInFlight = true;
  try {
  const contractFileData = await readSmallFile(contractFile);
  Object.assign(client, {
    name: formData.get("name"),
    ...(typeof billingProfileFromForm === "function" ? billingProfileFromForm(formData) : {}),
    ...(typeof formData.has === "function" && formData.has("billingFrequency") ? {billingFrequency:formData.get("billingFrequency")==="once"?"once":"monthly"} : {}),
    niche: formData.get("niche"),
    country: formData.get("country"),
    package: values.package,
    revenue: values.revenue,
    contractMonths: values.contractMonths,
    startDate: formData.get("startDate"),
    invoiceStartMonth: String(formData.get("invoiceStartMonth") || formData.get("startDate") || "").slice(0, 7),
    status: formData.get("status"),
    billingDay: Number(formData.get("billingDay")),
    contactName: formData.get("contactName"),
    contactPhone: formData.get("contactPhone"),
    email: String(formData.get("email")||"").trim().toLowerCase(),
    contractNote: formData.get("contractNote"),
  });
  if (contractFile?.name) {
    client.contractFileName = contractFile.name;
    client.contractFileData = contractFileData;
  }
  reconcileClientInvoiceStart(client, client.invoiceStartMonth);
  if (client.invoices?.[selectedMonthKey()] && Number(_confirmedBefore.clients.find(c=>c.id===client.id)?.revenue)!==values.revenue && !client.invoices[selectedMonthKey()].originalInvoice && client.invoices[selectedMonthKey()].invoiceStatus!=="Poslat" && !client.invoices[selectedMonthKey()].payments?.length) {
    client.invoices[selectedMonthKey()] = {
      ...client.invoices[selectedMonthKey()],
      amount: values.revenue,
    };
  }
  const previousClient=_confirmedBefore.clients.find(item=>item.id===client.id);
  if(previousClient?.name!==client.name){
    for(const rows of [state.leads||[],state.teamMembers||[]])for(const row of rows){
      if(row.clientId===client.id||(!row.clientId&&row.client===previousClient?.name&&_confirmedBefore.clients.filter(item=>item.name===previousClient.name).length===1)){row.clientId=client.id;row.client=client.name;}
    }
  }
  withLoginDefaults(client);
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  editClientModal.close();
  renderAll();
  showToast("Sačuvano", "Izmene klijenta su sačuvane.", "ok");
  } catch (error) {
    state = _confirmedBefore;
    showToast("Nije sačuvano", error.message || "Pokušaj ponovo; forma je zadržana.", "warn");
  } finally {
    adminConfirmedSaveInFlight = false;
    delete _confirmedTarget.dataset.saving;
  }
});

document.getElementById("portalLeadForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const client = selectedPortalClient();
  if (!client) return;
  const formData = new FormData(_confirmedTarget);
  const lead = {
    id: confirmedFormRecordId(_confirmedTarget),
    client: client.name,
    clientId: client.id,
    name: formData.get("name"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    location: formData.get("location"),
    source: formData.get("source"),
    service: formData.get("service"),
    estimate: Number(formData.get("estimate") || 0),
    responsible: formData.get("responsible"),
    status: formData.get("status"),
    priority: "Visok",
    nextAction: formData.get("nextAction"),
    note: formData.get("note"),
    lossReason: formData.get("lossReason"),
    customFields: {},
    createdAt: new Date().toISOString(),
    calledAt: isClientLeadStatusContacted(formData.get("status")) ? new Date().toISOString() : null,
    lastContact: "",
    lastStatusChangeAt: isClientLeadStatusContacted(formData.get("status")) ? new Date().toISOString() : "",
  };
  const isNewLead = !state.leads.some(item => item.id === lead.id);
  addConfirmedRecord(state.leads, lead);
  if (isNewLead) client.leads = Number(client.leads || 0) + 1;
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  document.getElementById("portalLeadPanel")?.setAttribute("hidden", "");
  renderAll();
  showToast("Sačuvano", "Lead je dodat za izabranog klijenta.", "ok");
});

document.getElementById("portalTeamForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const client = selectedPortalClient();
  if (!client) return;
  const formData = new FormData(_confirmedTarget);
  addConfirmedRecord(state.teamMembers, {
    id: confirmedFormRecordId(_confirmedTarget),
    client: client.name,
    clientId: client.id,
    name: formData.get("name"),
    role: formData.get("role"),
    phone: formData.get("phone"),
    email: formData.get("email"),
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  clearConfirmedFormRecordId(_confirmedTarget);
  _confirmedTarget.reset();
  renderAll();
  showToast("Sačuvano", "Osoba je dodata u tim klijenta.", "ok");
});

document.querySelector('#editClientForm select[name="package"]')?.addEventListener("change", (event) => {
  const form = document.getElementById("editClientForm");
  const values = packageValues(event.target.value, form.elements.revenue.value, form.elements.contractMonths.value);
  if (event.target.value !== "Custom") form.elements.revenue.value = values.revenue;
  form.elements.contractMonths.value = values.contractMonths || 3;
});

const invoiceMonthFilter = document.getElementById("invoiceMonthFilter");
if (invoiceMonthFilter) {
  invoiceMonthFilter.value = monthFilter || currentMonthKey();
  invoiceMonthFilter.addEventListener("change", (event) => {
    monthFilter = event.target.value;
    const dashboardMonth = document.getElementById("monthFilter");
    if (dashboardMonth) dashboardMonth.value = monthFilter;
    renderAll();
  });
}

const leadModal = document.getElementById("leadModal");
const leadButton = document.getElementById("openLeadModal");
if (leadButton && leadModal) leadButton.addEventListener("click", () => leadModal.showModal());
document.getElementById("closeLeadModal")?.addEventListener("click", () => leadModal?.close());
document.getElementById("cancelLead")?.addEventListener("click", () => leadModal?.close());

document.getElementById("leadForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);
  const _confirmedTarget = event.currentTarget;

  event.preventDefault();
  const formData = new FormData(_confirmedTarget);
  state.leads.unshift({
    id: crypto.randomUUID(),
    client: formData.get("client"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    service: formData.get("service"),
    source: formData.get("source"),
    status: "Novi",
    priority: formData.get("priority"),
    createdAt: new Date().toISOString(),
    calledAt: null,
    lastStatusChangeAt: "",
    customFields: {},
    note: "Ručno dodat lead.",
  });
  const client = state.clients.find((item) => item.name === formData.get("client"));
  if (client) client.leads = Number(client.leads) + 1;
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  _confirmedTarget.reset();
  leadModal?.close();
  renderAll();
  showToast("Sačuvano", "Lead je ručno dodat.", "ok");
});

async function updateLeadStatus(id, status) {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const lead = state.leads.find((item) => item.id === id);
  if (!lead) return;
  lead.status = normalizeLeadStatus(status);
  if (isClientLeadStatusContacted(lead.status) && !lead.calledAt) {
    lead.calledAt = new Date().toISOString();
  }
  lead.lastStatusChangeAt = new Date().toISOString();
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
  showToast("Sačuvano", `Lead je prebačen u status ${lead.status}.`, "ok");
}

function renderLeadClientOptions() {
  const select = document.getElementById("leadClientSelect");
  if (!select) return;
  select.innerHTML = state.clients.map((client) => `<option>${escapeInvoiceText(client.name)}</option>`).join("");
}

document.getElementById("addDealBtn")?.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const name = prompt("Naziv prilike");
  if (!name) return;
  state.deals.unshift({
    id: crypto.randomUUID(),
    name,
    country: "Austrija",
    value: 2500,
    stage: "Novi lead",
    note: "Dodato iz CRM-a.",
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
});

document.getElementById("addTaskBtn")?.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  const title = prompt("Naziv zadatka");
  if (!title) return;
  state.tasks.unshift({
    id: crypto.randomUUID(),
    role: "SMM",
    client: state.clients[0]?.name || "Novi klijent",
    title,
    due: "Danas",
    priority: "Srednji",
  });
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  renderAll();
});

async function downloadBackup(filename = "agency-crm-export.json") {
  let payload = state;
  if (window.location.protocol !== "file:") {
    const result = await window.MarketizoRemote.exportSnapshot({ complete: true });
    if (!result.ok) { showToast("Izvoz nije preuzet", result.error, "warn"); return false; }
    payload = result.payload;
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

document.getElementById("exportBtn").addEventListener("click", () => {
  downloadBackup("agency-crm-export.json");
});

document.getElementById("backupNowBtn")?.addEventListener("click", async () => {
  if (adminConfirmedSaveInFlight) { showToast("Čuvanje je u toku", "Sačekaj potvrdu prethodne izmene pa pokušaj ponovo.", "warn"); return; }
  const _confirmedBefore = structuredClone(state);

  state.backup = state.backup || {};
  state.backup.lastDownloadedAt = new Date().toISOString();
  if (!(await confirmAdminSave(_confirmedBefore))) return;
  downloadBackup(`marketizo-crm-backup-${currentDateKey()}.json`);
  renderAll();
});

setupPasswordToggles();
hydrateOnlineState().then(() => {
  window.MarketizoRemote?.startPolling((payload) => {
    state = loadState(payload);
    window.MarketizoRemote.adoptBaseline?.(state);
    onlineHydrationComplete = true;
    setAdminLoadStatus(true);
    renderAll();
  });
});
updateContextActions("admin");

// Compact filters and current-period defaults added for the admin workspace.
(() => {
  const currentLocalMonth = () => {
    return currentMonthKey();
  };

  const setHomeCurrentMonth = () => {
    const home = document.getElementById("admin");
    const month = document.getElementById("monthFilter");
    if (!home?.classList.contains("active") || !month) return;
    const changed = month.value !== currentLocalMonth() || Boolean(dateFromFilter || dateToFilter);
    month.value = currentLocalMonth();
    const from = document.getElementById("dateFromFilter");
    const to = document.getElementById("dateToFilter");
    dateFromFilter = "";
    dateToFilter = "";
    if (from) from.value = "";
    if (to) to.value = "";
    if (changed) month.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const minutesFromText = (value) => {
    const text = String(value || "").toLowerCase().replace(/\s+/g, " ");
    let minutes = 0;
    const hours = text.match(/([\d.,]+)\s*h/);
    const mins = text.match(/([\d.,]+)\s*min/);
    if (mins) minutes = Number(mins[1].replace(",", "."));
    else if (hours) minutes = Number(hours[1].replace(",", ".")) * 60;
    if (!hours && !mins) {
      const number = Number(text.replace(/[^\d,.-]/g, "").replace(",", "."));
      if (Number.isFinite(number)) minutes = number;
    }
    return Number.isFinite(minutes) ? minutes : 0;
  };

  const enhanceWorkHours = () => {
    const body = document.getElementById("employeeWorkRows");
    const count = document.getElementById("employeeWorkRowsCount");
    if (!body || !count) return;
    let total = document.getElementById("employeeWorkHoursTotal");
    if (!total) {
      const summary = document.createElement("div");
      summary.className = "worklog-summary";
      total = document.createElement("strong");
      total.id = "employeeWorkHoursTotal";
      const summaryParent = count.parentElement;
      summary.append(count, total);
      summaryParent?.append(summary);
    }
    const sync = () => {
      const rows = [...body.querySelectorAll("tr")].filter((row) => getComputedStyle(row).display !== "none");
      const minutes = rows.reduce((sum, row) => sum + minutesFromText(row.children[2]?.textContent), 0);
      const hours = minutes / 60;
      const nextTotal = `Ukupno ${new Intl.NumberFormat("sr-RS", { maximumFractionDigits: 2 }).format(hours)}h`;
      if (total.textContent !== nextTotal) total.textContent = nextTotal;
    };
    if (!body.dataset.totalReady) {
      body.dataset.totalReady = "true";
      new MutationObserver(sync).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
      [document.getElementById("employeeWorkPersonFilter"), document.getElementById("employeeWorkMonthFilter"), document.getElementById("employeeWorkClientFilter"), document.getElementById("resetEmployeeWorkFilters")]
        .filter(Boolean)
        .forEach((control) => control.addEventListener("change", () => setTimeout(sync, 0)));
    }
    sync();
  };

  const enhanceClientCostPicker = () => {
    const picker = document.querySelector(".client-cost-employee-picker");
    if (!picker || picker.dataset.compactReady) return;
    picker.dataset.compactReady = "true";
    const hiddenSelect = document.getElementById("clientCostEmployees");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "client-cost-picker-trigger";
    trigger.setAttribute("aria-expanded", "false");
    const dropdown = document.createElement("div");
    dropdown.className = "client-cost-picker-dropdown";
    dropdown.hidden = true;
    [...picker.children].filter((child) => child !== hiddenSelect).forEach((child) => dropdown.append(child));
    picker.insertBefore(trigger, hiddenSelect || null);
    picker.insertBefore(dropdown, hiddenSelect || null);

    const update = () => {
      const checked = [...picker.querySelectorAll('#clientCostEmployeeList input[type="checkbox"]:checked')];
      const total = picker.querySelectorAll('#clientCostEmployeeList input[type="checkbox"]').length;
      trigger.textContent = checked.length ? `${checked.length} zaposlenih izabrano` : `Svi zaposleni (${total})`;
    };
    trigger.addEventListener("click", () => {
      dropdown.hidden = !dropdown.hidden;
      trigger.setAttribute("aria-expanded", String(!dropdown.hidden));
      if (!dropdown.hidden) document.getElementById("clientCostEmployeeSearch")?.focus();
    });
    picker.addEventListener("change", update);
    const list = picker.querySelector("#clientCostEmployeeList");
    if (list) new MutationObserver(update).observe(list, { childList: true });
    picker.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => setTimeout(update, 0)));
    document.addEventListener("click", (event) => {
      if (!picker.contains(event.target)) {
        dropdown.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      }
    });
    update();
  };

  const enhance = () => {
    enhanceWorkHours();
    enhanceClientCostPicker();
  };
  window.addEventListener("load", () => {
    setTimeout(() => {
      setHomeCurrentMonth();
      enhance();
    }, 250);
  });
  window.addEventListener("hashchange", () => setTimeout(() => {
    if (location.hash === "#admin" || location.hash === "" || location.hash === "#") setHomeCurrentMonth();
    enhance();
  }, 80));
  document.addEventListener("click", (event) => {
    if (!event.target.closest('.nav-item[data-view="admin"], [data-go-view="admin"]')) return;
    setTimeout(setHomeCurrentMonth, 80);
  });
  new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
})();
// Final opening balances for the official work-time tracking start on 01.09.2026.
// Historical monthly totals remain visible, but must not be added again to these balances.
function applySeptember2026OpeningBalancesV1() {
  state.backup = state.backup || {};
  if (state.backup.september2026OpeningBalancesV1) return false;

  const normalize = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const resetHistoryAndSetAugustBalance = (name, augustBalance) => {
    const employee = (state.employees || []).find((item) => normalize(item.name) === normalize(name));
    if (!employee) return;
    employee.openingHourBalance = 0;
    employee.openingBalanceMonth = "2025-12";
    employee.monthlyBalanceOverrides = {
      ...(employee.monthlyBalanceOverrides || {}),
      "2026-01": 0,
      "2026-02": 0,
      "2026-03": 0,
      "2026-04": 0,
      "2026-05": 0,
      "2026-06": 0,
      "2026-07": 0,
      "2026-08": augustBalance,
    };
  };

  resetHistoryAndSetAugustBalance("Dejan Klement", 10 + (20 / 60));
  resetHistoryAndSetAugustBalance("Nikola Marjanovic", -(21 + (35 / 60)));
  state.backup.september2026OpeningBalancesV1 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.


function applyDejanSeptember2026OpeningBalanceV2() {
  state.backup = state.backup || {};
  if (state.backup.dejanSeptember2026OpeningBalanceV2) return false;
  const employee = (state.employees || []).find((item) => String(item.name || "").trim() === "Dejan Klement");
  if (!employee) return false;
  employee.openingHourBalance = 0;
  employee.openingBalanceMonth = "2025-11";
  employee.monthlyBalanceOverrides = {
    ...(employee.monthlyBalanceOverrides || {}),
    "2025-12": 0,
    "2026-01": 0,
    "2026-02": 0,
    "2026-03": 0,
    "2026-04": 0,
    "2026-05": 0,
    "2026-06": 0,
    "2026-07": 0,
    "2026-08": 10 + (20 / 60),
  };
  state.backup.dejanSeptember2026OpeningBalanceV2 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.

// Confirmed opening balances for official tracking from 01.09.2026.
function applySeptember2026ConfirmedBalancesV2() {
  state.backup = state.backup || {};
  if (state.backup.september2026ConfirmedBalancesV2) return false;

  const normalizeConfirmedBalanceName = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const setConfirmedOpeningBalance = (name, balance) => {
    const employee = (state.employees || []).find((item) =>
      normalizeConfirmedBalanceName(item.name) === normalizeConfirmedBalanceName(name)
    );
    if (!employee) return;
    employee.openingHourBalance = 0;
    employee.openingBalanceMonth = "2025-12";
    employee.monthlyBalanceOverrides = {
      ...(employee.monthlyBalanceOverrides || {}),
      "2026-01": 0,
      "2026-02": 0,
      "2026-03": 0,
      "2026-04": 0,
      "2026-05": 0,
      "2026-06": 0,
      "2026-07": 0,
      "2026-08": balance,
    };
  };

  const hazim = (state.employees || []).find((item) =>
    normalizeConfirmedBalanceName(item.name) === "hazim hadzic"
  );
  if (hazim) {
    hazim.weeklyHours = 30;
    hazim.weeklyHoursByMonth = {
      ...(hazim.weeklyHoursByMonth || {}),
      "2026-06": 30,
      "2026-07": 30,
      "2026-08": 30,
    };
  }
  setConfirmedOpeningBalance("Hazim Hadzic", 8);
  setConfirmedOpeningBalance("Milica Blagojevic", 2);
  setConfirmedOpeningBalance("Luka Cvorovic", 0);
  setConfirmedOpeningBalance("Aleksa Damjanovic", 12);
  setConfirmedOpeningBalance("Vukasin Vojnovic", 5);
  setConfirmedOpeningBalance("Luka Nikolic", 0);
  setConfirmedOpeningBalance("Aleksandar Bugarin", 0);

  const vukasin = (state.employees || []).find((item) =>
    normalizeConfirmedBalanceName(item.name) === "vukasin cvetkovic"
  );
  if (vukasin) {
    vukasin.weeklyHours = 20;
    vukasin.weeklyHoursByMonth = {
      ...(vukasin.weeklyHoursByMonth || {}),
      "2026-08": 20,
      "2026-09": 20,
    };
  }
  setConfirmedOpeningBalance("Vukasin Cvetkovic", -24.5);

  state.backup.september2026ConfirmedBalancesV2 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.


function applyLukaNikolicAndBugarinAbsencesV3() {
  state.backup = state.backup || {};
  if (state.backup.lukaNikolicAndBugarinAbsencesV3) return false;
  const normalizeAbsenceName = (value) => String(value || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");
  const confirmed = [
    ["Luka Nikolic", "2026-06-29", "2026-07-03", 5],
    ["Luka Nikolic", "2026-07-30", "2026-07-31", 2],
    ["Luka Nikolic", "2026-08-05", "2026-08-18", 10],
    ["Aleksandar Bugarin", "2026-05-11", "2026-05-15", 5],
    ["Aleksandar Bugarin", "2026-06-03", "2026-06-09", 5],
    ["Aleksandar Bugarin", "2026-07-01", "2026-07-09", 7],
    ["Aleksandar Bugarin", "2026-08-27", "2026-09-01", 4],
  ];
  state.employeeAbsences = state.employeeAbsences || [];
  const lukaNikolic = (state.employees || []).find((item) =>
    normalizeAbsenceName(item.name) === "luka nikolic"
  );
  if (lukaNikolic) {
    lukaNikolic.startDate = "2026-03-09";
    lukaNikolic.weeklyHours = 20;
  }
  const aleksandarBugarin = (state.employees || []).find((item) =>
    normalizeAbsenceName(item.name) === "aleksandar bugarin"
  );
  if (aleksandarBugarin) {
    aleksandarBugarin.startDate = "2026-04-01";
    aleksandarBugarin.weeklyHours = 20;
  }
  confirmed.forEach(([name, startDate, endDate, days]) => {
    const employee = (state.employees || []).find((item) =>
      normalizeAbsenceName(item.name) === normalizeAbsenceName(name)
    );
    if (!employee) return;
    state.employeeAbsences = state.employeeAbsences.filter((absence) => !(
      absence.employeeId === employee.id
      && absence.type === "Godišnji odmor"
      && absence.startDate === startDate
      && absence.endDate === endDate
    ));
    state.employeeAbsences.push({
      id: `confirmed-vacation-${employee.id}-${startDate}`,
      employeeId: employee.id,
      type: "Godišnji odmor",
      startDate,
      endDate,
      days,
      note: "Potvrđen istorijski godišnji odmor",
      status: "Odobreno",
    });
  });
  state.backup.lukaNikolicAndBugarinAbsencesV3 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.


// Normalize every existing full-time profile to the contractual 38.5-hour week.
function applyFullTime385HoursV1() {
  state.backup = state.backup || {};
  if (state.backup.fullTime385HoursV1) return false;
  (state.employees || []).forEach((employee) => {
    if (Number(employee.weeklyHours || 0) >= 38) employee.weeklyHours = 38.5;
    if (!employee.weeklyHoursByMonth) return;
    Object.keys(employee.weeklyHoursByMonth).forEach((monthKey) => {
      if (Number(employee.weeklyHoursByMonth[monthKey] || 0) >= 38) {
        employee.weeklyHoursByMonth[monthKey] = 38.5;
      }
    });
  });
  state.backup.fullTime385HoursV1 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.


// Keep CRM creation history separate from the first invoice month.
// Only empty, unsent and unpaid invoice drafts before the selected month are removed.
function applyInvoiceStartMonthV1() {
  state.backup = state.backup || {};
  if (state.backup.invoiceStartMonthV1) return false;
  (state.clients || []).forEach((client) => {
    const monthKey = invoiceStartMonthFor(client);
    if (monthKey) reconcileClientInvoiceStart(client, monthKey);
  });
  state.backup.invoiceStartMonthV1 = true;
  return true;
}

// Legacy correction is available only as an explicit migration.




function employeeRoles(value) {
  const canonical = ['Editor','Lider editora','Scenario','Scenario Leader','Snimatelj','Snimatelj Leader','Social Media Manager','Social Media Manager Leader','Founder','Co Founder','Direktor','Sales'];
  const input = Array.isArray(value) ? value : [value];
  const result = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    let text = item;
    const protectedTitles = [];
    for (const title of ['Founder / Strategija','Co-founder / Operativa']) {
      const pattern = new RegExp(title.replace(/\//g, '\\s*\\/\\s*'), 'gi');
      text = text.replace(pattern, match => { protectedTitles.push(match); return '\u0001'+(protectedTitles.length-1)+'\u0001'; });
    }
    for (let part of text.split(/\s*[/,;|\n]\s*/)) {
      part = part.replace(/\u0001(\d+)\u0001/g, (_,i) => protectedTitles[Number(i)]).trim();
      if (!part) continue;
      const normalized = part.toLowerCase().replace(/\s+/g,' ');
      const aliases = {'smm':'Social Media Manager','smm leader':'Social Media Manager Leader','scenarista':'Scenario','founder / strategija':'Founder','co-founder / operativa':'Co Founder','co founer':'Co Founder'};
      const role = aliases[normalized] || canonical.find(r=>r.toLowerCase()===normalized) || part;
      if (!result.some(r=>r.toLowerCase()===role.toLowerCase())) result.push(role);
    }
  }
  return result;
}
function employeeHasSmm(value) { return employeeRoles(value).some(role => ['Social Media Manager','Social Media Manager Leader','Scenario','Scenario Leader'].includes(role)); }

// Load counting controls on admin forms without duplicating the script across CRM pages.
if (document.getElementById("employeeWorkForm")) {
  const workProductionScript = document.createElement("script");
  workProductionScript.src = "work-production.js?v=20261031-simple-quantity";
  workProductionScript.onload = () => {
    const form = document.getElementById("employeeWorkForm");
    window.MarketizoProduction?.attach(form, () => ({ employeeId: form.elements.employeeId.value, activityId: form.elements.activityId.value, clientId: form.elements.clientId.value }));
  };
  document.head.append(workProductionScript);
}

// Multi-role UI keeps the existing position field/storage contract intact.
var employeePositionPickers = new WeakMap();
function ensureEmployeePositionOption() { /* Existing position values are preserved by setEmployeePositions. */ }
function setEmployeePositions(input, value) {
  const picker = employeePositionPickers.get(input);
  if (!picker) return;
  input.value = String(value || '');
  const selected = employeeRoles(input.value);
  const roles = [...new Set([...picker.roles, ...selected])];
  picker.roles = roles;
  picker.box.replaceChildren();
  roles.forEach(role => {
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;align-items:center;gap:12px;margin:0;padding:13px 15px;min-height:50px;border:1px solid #e3e7e2;border-radius:12px;background:#fff;font-size:14px;font-weight:600;line-height:1.35;cursor:pointer;transition:background .15s,border-color .15s;box-sizing:border-box';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox'; checkbox.name = 'employeePositionChoice'; checkbox.value = role;
    checkbox.checked = selected.includes(role); checkbox.style.cssText = 'width:17px;height:17px;min-height:17px;margin:0;flex:0 0 17px;accent-color:#f47b20';
    const paint = () => { label.style.background = checkbox.checked ? '#fff4e9' : '#fff'; label.style.borderColor = checkbox.checked ? '#f4a66a' : '#e3e7e2'; };
    paint();
    label.append(checkbox, document.createTextNode(role)); picker.box.append(label);
    checkbox.addEventListener('change', () => {
      paint();
      const checked = [...picker.box.querySelectorAll('input[type="checkbox"]')].filter(item=>item.checked).map(item=>item.value);
      input.value = checked.join(' / ');
      picker.box.querySelector('input')?.setCustomValidity(checked.length ? '' : 'Izaberi bar jednu poziciju.');
      input.dispatchEvent(new Event('input', { bubbles:true }));
    });
  });
  picker.box.querySelector('input')?.setCustomValidity(selected.length ? '' : 'Izaberi bar jednu poziciju.');
}
function setupEmployeePositionSelection() {
  const canonical = ['Editor','Lider editora','Scenario','Scenario Leader','Snimatelj','Snimatelj Leader','Social Media Manager','Social Media Manager Leader','Founder','Co Founder','Direktor','Sales'];
  document.querySelectorAll('input[name="position"]').forEach(input => {
    if (employeePositionPickers.has(input)) return;
    const existing = typeof state !== 'undefined' ? (state.employees || []).flatMap(e=>employeeRoles(e.position)) : [];
    const roles = [...new Set([...canonical,...existing])];
    const fieldset = document.createElement('fieldset');
    fieldset.style.cssText = 'min-width:0;margin:0;border:0;padding:0;grid-column:1 / -1;background:transparent';
    const legend = document.createElement('legend'); legend.textContent = 'Pozicije'; legend.style.cssText = 'padding:0;margin-bottom:10px;font-size:14px;font-weight:600;color:#405448';
    const box = document.createElement('div'); box.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:10px';
    const note = document.createElement('small');
    note.textContent = 'Izaberi jednu ili više pozicija. SMM i Scenario imaju pristup Upitnicima, uključujući Leader pozicije.';
    note.style.cssText='display:block;margin-top:9px;font-size:12px;font-weight:400;color:#66776d;line-height:1.5';fieldset.append(legend,box,note);
    const originalLabel = input.closest('label');
    if (originalLabel) { originalLabel.hidden = true; originalLabel.insertAdjacentElement('afterend',fieldset); }
    else input.insertAdjacentElement('afterend',fieldset);
    input.type = 'hidden'; input.required = false;
    employeePositionPickers.set(input,{roles,box});
    setEmployeePositions(input,input.value);
    input.form?.addEventListener('reset',()=>setTimeout(()=>setEmployeePositions(input,input.value),0));
  });
}
setupEmployeePositionSelection();



