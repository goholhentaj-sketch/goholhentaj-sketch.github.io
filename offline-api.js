(() => {
  const databaseName = 'agi-app-local';
  const databaseVersion = 1;
  const sessionKey = 'agi-app-local-session';
  const operatorId = 'opol8999';
  const areaNames = [
    ['01', 'Handel stalą', 'TRANSAKCJE'],
    ['02', 'Kontrahenci', 'KLIENCI'],
    ['03', 'Transport', 'LOGISTYKA'],
    ['04', 'Dokumenty dostaw', 'DOKUMENTACJA'],
    ['05', 'Magazyny', 'ZAPASY'],
    ['06', 'Jakość materiałów', 'KONTROLA JAKOŚCI'],
    ['07', 'Centrum operacyjne', 'OPERACJE'],
    ['08', 'Flota europejska', 'TRANSPORT']
  ];
  const purchaseModels = [
    ['Kręgi stalowe walcowane na gorąco', 'S235JR', 'BLACHY I KRĘGI'],
    ['Blacha stalowa gorącowalcowana 8 mm', 'S355JR', 'BLACHY I KRĘGI'],
    ['Blacha stalowa zimnowalcowana 2 mm', 'DC01', 'BLACHY I KRĘGI'],
    ['Profil dwuteowy konstrukcyjny HEB 300', 'S355J2', 'PROFILE I BELKI'],
    ['Belka konstrukcyjna IPE 400', 'S355JR', 'PROFILE I BELKI'],
    ['Kształtownik stalowy zamknięty 120×80', 'S355J2H', 'PROFILE I BELKI'],
    ['Pręty zbrojeniowe żebrowane', 'B500B', 'STAL ZBROJENIOWA'],
    ['Walcówka stalowa w kręgach', 'SAE 1008', 'STAL ZBROJENIOWA'],
    ['Blacha nierdzewna szczotkowana 304', '1.4301', 'STAL NIERDZEWNA'],
    ['Rura konstrukcyjna bezszwowa', 'P235GH', 'RURY STALOWE'],
    ['Taśma stalowa ocynkowana', 'DX51D+Z', 'TAŚMY I OCYNK'],
    ['Płaskownik stalowy 100×10', 'S235JR', 'WYROBY DŁUGIE']
  ];
  const purchaseStart = Date.UTC(2001, 0, 1);
  const purchaseCount = 98566;
  let databasePromise;
  let activeSession;
  let encryptionKey;

  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, databaseVersion);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('records')) {
          request.result.createObjectStore('records', { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('Nie można otworzyć lokalnej bazy danych aplikacji.'));
      request.onblocked = () => reject(new Error('Lokalna baza danych jest zablokowana przez inną kartę aplikacji.'));
    });
    return databasePromise;
  }

  async function readRecord(key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('records', 'readonly');
      const request = transaction.objectStore('records').get(key);
      request.onsuccess = () => resolve(request.result ? request.result.value : undefined);
      request.onerror = () => reject(new Error('Nie można odczytać danych zapisanych na tym urządzeniu.'));
    });
  }

  async function writeRecord(key, value) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('records', 'readwrite');
      transaction.objectStore('records').put({ key, value });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Nie można zapisać danych na tym urządzeniu.'));
      transaction.onabort = () => reject(new Error('Zapis danych na tym urządzeniu został przerwany.'));
    });
  }

  function deterministic(seed, max) {
    let value = seed >>> 0;
    value = (value * 1664525 + 1013904223) >>> 0;
    return value % max;
  }

  function generatePurchase(row) {
    const modelIndex = deterministic(0x51000000 + row * 7919, purchaseModels.length);
    const model = purchaseModels[modelIndex];
    const days = Math.floor((Date.now() - purchaseStart) / 86400000);
    const date = new Date(purchaseStart + deterministic(0x22000000 + row * 104729, Math.max(1, days + 1)) * 86400000);
    return {
      transactionId: `AG-TX-${String(row + 1).padStart(8, '0')}`,
      product: model[0],
      grade: model[1],
      category: model[2],
      valueNet: (42000 + deterministic(0x33000000 + row * 3571, 928750) + (modelIndex * 1250)).toFixed(2),
      quantity: 120 + deterministic(0x44000000 + row * 1873, 880),
      tonnes: 18 + deterministic(0x44000000 + row * 1873, 83),
      date: date.toISOString().slice(0, 10)
    };
  }

  function purchaseDetail(row) {
    const item = generatePurchase(row);
    const routes = ['Katowice → Rotterdam', 'Hamburg → Warszawa', 'Praga → Mediolan', 'Antwerpia → Lyon', 'Szczecin → Budapeszt'];
    const trucks = ['DAF XG 480', 'Volvo FH 500', 'Scania R 500', 'MAN TGX 18.520', 'Mercedes-Benz Actros 1848'];
    const customers = ['Baltic Construction Group', 'NordWerk Industrie', 'EuroBuild Materials', 'Alpine Metal Works', 'Danube Infrastructure'];
    const projects = ['Terminal portowy Rotterdam R4', 'Hala produkcyjna Poznań P2', 'Mosty Danube', 'Magazyn Hamburg H7', 'Hala Katowice K12'];
    const index = row >>> 0;
    const year = 2001 + deterministic(index * 617, 26);
    const number = deterministic(index * 941, 899999);
    return {
      ...item,
      counterparty: customers[deterministic(index * 317, customers.length)],
      project: projects[deterministic(index * 419, projects.length)],
      projectCode: `PR-${String(deterministic(index * 523, 8999)).padStart(4, '0')}-${year}`,
      route: routes[deterministic(index * 139, routes.length)],
      truck: trucks[deterministic(index * 223, trucks.length)],
      truckId: `AG-${1001 + deterministic(index * 727, 229)}`,
      reference: `ZAM/${year}/${String(number).padStart(6, '0')}`,
      documents: [
        { number: `FV/${year}/${String(number).padStart(6, '0')}`, type: 'Faktura VAT', status: 'ZATWIERDZONA' },
        { number: `SW/${String(deterministic(index * 947, 899999)).padStart(6, '0')}`, type: 'Świadectwo jakości', status: 'ZATWIERDZONY' },
        { number: `LP/${String(deterministic(index * 953, 899999)).padStart(6, '0')}`, type: 'Lista pakunkowa', status: 'ZATWIERDZONA' },
        { number: `CM/${String(deterministic(index * 967, 899999)).padStart(6, '0')}`, type: 'Certyfikat materiału', status: 'ZATWIERDZONY' },
        { number: `DZ/${String(deterministic(index * 971, 899999)).padStart(6, '0')}`, type: 'Deklaracja zgodności', status: 'ZATWIERDZONA' }
      ]
    };
  }

  function generateServerData(index) {
    const [number, name, category] = areaNames[index];
    const base = (index + 1) * 991;
    const statuses = ['VERIFIED', 'VERIFIED', 'MONITORED', 'VERIFIED'];
    const actions = ['Wysłano zamówienie na blachy S235', 'Potwierdzono transport kręgów stalowych', 'Przyjęto dostawę profili HEB', 'Zarezerwowano ładunek prętów zbrojeniowych', 'Zaktualizowano termin dostawy', 'Zatwierdzono dokumentację materiałową'];
    const companies = ['Silesia Steel Trade', 'Baltic Construction Group', 'NordWerk Industrie', 'EuroBuild Materials', 'Alpine Metal Works', 'Danube Infrastructure'];
    return {
      number,
      name,
      category,
      status: 'OPERATIONAL',
      uptime: number === '01' ? new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : (index === 6 ? '99.91%' : '99.98%'),
      load: 18 + deterministic(base, 57),
      latency: 12 + deterministic(base + 2, 34),
      clients: Array.from({ length: 18 }, (_, row) => ({
        id: `CL-${number}-${String(row + 1).padStart(4, '0')}`,
        name: companies[row % companies.length],
        trust: 87 + deterministic(base + row, 13),
        state: row % 7 === 0 ? 'REVIEW' : 'ACTIVE',
        lastSeen: `${String(8 + (row % 11)).padStart(2, '0')}:${String((row * 7 + index) % 60).padStart(2, '0')}`
      })),
      transactions: Array.from({ length: 24 }, (_, row) => ({
        id: `TX-${number}-${Date.now().toString(36).slice(-4).toUpperCase()}-${String(row + 1).padStart(3, '0')}`,
        action: actions[(row + index) % actions.length],
        amount: `${(42000 + deterministic(base + row * 7, 920000)).toLocaleString('pl-PL')} PLN · ${18 + deterministic(base + row * 3, 83)} t`,
        status: statuses[(row + index) % statuses.length],
        time: `${String(6 + (row % 14)).padStart(2, '0')}:${String((row * 11 + index * 3) % 60).padStart(2, '0')}:00Z`
      })),
      events: Array.from({ length: 12 }, (_, row) => ({
        time: `${String(9 + (row % 10)).padStart(2, '0')}:${String((row * 5 + index) % 60).padStart(2, '0')}`,
        label: actions[(row + index + 2) % actions.length],
        detail: `AG-${String(1000 + index * 12 + row).padStart(6, '0')} · ${['Katowice → Rotterdam', 'Hamburg → Warszawa', 'Praga → Mediolan', 'Antwerpia → Lyon'][row % 4]}`,
        tone: row % 5 === 0 ? 'amber' : 'green'
      })),
      keyId: `AG-OPS-${number}-LOCAL`
    };
  }

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function session() {
    const current = activeSession;
    if (!current || current.expiresAt <= Date.now()) {
      activeSession = undefined;
      encryptionKey = undefined;
      return null;
    }
    current.expiresAt = Date.now() + 30 * 60 * 1000;
    return current;
  }

  function requireSession() {
    const current = session();
    if (!current || !encryptionKey) throw new Error('Zaloguj się ponownie, aby kontynuować.');
    return current;
  }

  async function derivePasswordMaterial(password, salt) {
    if (!window.crypto || !window.crypto.subtle) throw new Error('Ta przeglądarka nie obsługuje bezpiecznego zapisu hasła. Otwórz aplikację przez HTTPS.');
    const material = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const algorithm = {
      name: 'PBKDF2',
      salt,
      iterations: 120000,
      hash: 'SHA-256'
    };
    const [verifier, key] = await Promise.all([
      window.crypto.subtle.deriveBits(algorithm, material, 256),
      window.crypto.subtle.deriveKey(algorithm, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    ]);
    return { verifier: new Uint8Array(verifier), key };
  }

  async function readAssignments() {
    requireSession();
    const encrypted = await readRecord('fleet-assignments-encrypted');
    if (!encrypted) {
      const legacy = (await readRecord('fleet-assignments')) || {};
      await writeEncryptedAssignments(legacy);
      return legacy;
    }
    try {
      const plaintext = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(encrypted.iv) },
        encryptionKey,
        new Uint8Array(encrypted.ciphertext)
      );
      return JSON.parse(new TextDecoder().decode(plaintext));
    } catch {
      throw new Error('Nie można odszyfrować lokalnych danych. Sprawdź hasło lub przywróć prawidłową kopię.');
    }
  }

  async function writeEncryptedAssignments(value) {
    requireSession();
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      encryptionKey,
      new TextEncoder().encode(JSON.stringify(value))
    );
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('records', 'readwrite');
      const records = transaction.objectStore('records');
      records.put({
        key: 'fleet-assignments-encrypted',
        value: { iv: Array.from(iv), ciphertext: Array.from(new Uint8Array(ciphertext)) }
      });
      records.delete('fleet-assignments');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Nie można zaszyfrować i zapisać zleceń floty.'));
      transaction.onabort = () => reject(new Error('Zapis zaszyfrowanych zleceń został przerwany.'));
    });
  }

  async function login(body) {
    if (String(body.username || '').trim() !== operatorId) throw new Error('Nieprawidłowy identyfikator operatora.');
    const password = String(body.password || '');
    if (password.length < 8 || password.length > 256) throw new Error('Hasło musi mieć od 8 do 256 znaków.');
    let credential = await readRecord('credential');
    if (!credential) {
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const { verifier, key } = await derivePasswordMaterial(password, salt);
      credential = {
        salt: Array.from(salt),
        verifier: Array.from(verifier),
        createdAt: new Date().toISOString()
      };
      await writeRecord('credential', credential);
      encryptionKey = key;
    } else {
      const { verifier: candidate, key } = await derivePasswordMaterial(password, new Uint8Array(credential.salt));
      const expected = new Uint8Array(credential.verifier);
      let difference = candidate.length ^ expected.length;
      for (let index = 0; index < Math.min(candidate.length, expected.length); index += 1) difference |= candidate[index] ^ expected[index];
      if (difference !== 0) throw new Error('Nieprawidłowe hasło.');
      encryptionKey = key;
    }
    activeSession = { user: operatorId, expiresAt: Date.now() + 30 * 60 * 1000 };
    localStorage.removeItem(sessionKey);
    try {
      await readAssignments();
    } catch (error) {
      activeSession = undefined;
      encryptionKey = undefined;
      throw error;
    }
    return { user: operatorId };
  }

  function purchasePage(search) {
    const page = Math.max(1, Number.parseInt(search.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(10, Number.parseInt(search.get('pageSize') || '50', 10) || 50));
    const query = (search.get('q') || '').trim().toLocaleLowerCase('pl-PL');
    const dateFrom = search.get('dateFrom') || '';
    const dateTo = search.get('dateTo') || '';
    if (!query && !dateFrom && !dateTo) {
      const start = (page - 1) * pageSize;
      return {
        total: purchaseCount,
        page,
        pageSize,
        totalPages: Math.ceil(purchaseCount / pageSize),
        purchases: Array.from({ length: Math.min(pageSize, purchaseCount - start) }, (_, index) => generatePurchase(start + index))
      };
    }
    const matches = [];
    for (let row = 0; row < purchaseCount; row += 1) {
      const item = generatePurchase(row);
      const searchable = Object.values(item).join(' ').toLocaleLowerCase('pl-PL');
      if (query && !searchable.includes(query)) continue;
      if (dateFrom && item.date < dateFrom) continue;
      if (dateTo && item.date > dateTo) continue;
      matches.push(item);
    }
    const start = (page - 1) * pageSize;
    return {
      total: matches.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(matches.length / pageSize)),
      purchases: matches.slice(start, start + pageSize)
    };
  }

  function validateBackup(backup) {
    if (!backup || backup.format !== 'agi-app-backup' || backup.version !== 1 ||
      !backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
      throw new Error('Plik nie jest poprawną kopią zapasową AGI App.');
    }
    const { credential, encryptedFleetAssignments } = backup.data;
    if (!credential || !Array.isArray(credential.salt) || credential.salt.length !== 16 ||
      !credential.salt.every(value => Number.isInteger(value) && value >= 0 && value <= 255) ||
      !Array.isArray(credential.verifier) || credential.verifier.length !== 32 ||
      !credential.verifier.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
      throw new Error('Kopia nie zawiera poprawnego profilu dostępu.');
    }
    if (!encryptedFleetAssignments || !Array.isArray(encryptedFleetAssignments.iv) ||
      encryptedFleetAssignments.iv.length !== 12 ||
      !encryptedFleetAssignments.iv.every(value => Number.isInteger(value) && value >= 0 && value <= 255) ||
      !Array.isArray(encryptedFleetAssignments.ciphertext) || encryptedFleetAssignments.ciphertext.length < 16 ||
      encryptedFleetAssignments.ciphertext.length > 5 * 1024 * 1024 ||
      !encryptedFleetAssignments.ciphertext.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
      throw new Error('Kopia nie zawiera poprawnie zaszyfrowanych zleceń floty.');
    }
    return {
      credential: {
        salt: [...credential.salt],
        verifier: [...credential.verifier],
        createdAt: typeof credential.createdAt === 'string' ? credential.createdAt : new Date().toISOString()
      },
      encryptedFleetAssignments: {
        iv: [...encryptedFleetAssignments.iv],
        ciphertext: [...encryptedFleetAssignments.ciphertext]
      }
    };
  }

  async function writeBackup(backup) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('records', 'readwrite');
      const records = transaction.objectStore('records');
      records.clear();
      records.put({ key: 'credential', value: backup.credential });
      records.put({ key: 'fleet-assignments-encrypted', value: backup.encryptedFleetAssignments });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Nie udało się odtworzyć kopii danych.'));
      transaction.onabort = () => reject(new Error('Odtwarzanie kopii danych zostało przerwane.'));
    });
  }

  async function dispatch(path, method, body) {
    requireSession();
    const store = await readAssignments();
    if (path === '/api/fleet/dispatch' && method === 'GET') return { assignments: store };
    const control = path.match(/^\/api\/fleet\/dispatch\/(AG-\d{3})\/control$/);
    const route = path.match(/^\/api\/fleet\/dispatch\/(AG-\d{3})$/);
    const truckId = (control || route || [])[1];
    if (!truckId || Number(truckId.slice(3)) < 1 || Number(truckId.slice(3)) > 230) throw new Error('Nie znaleziono pojazdu.');
    if (route && method === 'PUT') {
      const locationIsValid = value => value && typeof value.address === 'string' && value.address.trim().length > 0 &&
        value.address.length <= 200 && Number.isFinite(value.lat) && Number.isFinite(value.lon) &&
        value.lat >= -85 && value.lat <= 85 && value.lon >= -180 && value.lon <= 180;
      if (!locationIsValid(body.origin) || !locationIsValid(body.destination) ||
        !Array.isArray(body.waypoints) || body.waypoints.length > 5 || body.waypoints.some(item => !locationIsValid(item))) {
        throw new Error('Podaj poprawny adres początku, celu i przystanków trasy.');
      }
      if (typeof body.routePolyline !== 'string' || body.routePolyline.length < 1 || body.routePolyline.length > 12000 ||
        !/^[\x3f-\x7e]+$/.test(body.routePolyline)) throw new Error('Brak poprawnej geometrii trasy.');
      if (![body.distanceMeters, body.durationSeconds, body.speedKmh].every(Number.isFinite) ||
        body.distanceMeters < 1 || body.distanceMeters > 20000000 || body.durationSeconds < 1 ||
        body.durationSeconds > 200000 || body.speedKmh < 30 || body.speedKmh > 100) {
        throw new Error('Parametry trasy wykraczają poza dozwolony zakres.');
      }
      store[truckId] = {
        origin: { ...body.origin, address: body.origin.address.trim() },
        waypoints: body.waypoints.map(item => ({ ...item, address: item.address.trim() })),
        destination: { ...body.destination, address: body.destination.address.trim() },
        routePolyline: body.routePolyline,
        distanceMeters: body.distanceMeters,
        durationSeconds: body.durationSeconds,
        speedKmh: body.speedKmh,
        status: 'planned',
        progressMeters: 0,
        startedAt: null,
        updatedAt: new Date().toISOString()
      };
      await writeEncryptedAssignments(store);
      return { assignment: clone(store[truckId]) };
    }
    if (control && method === 'POST') {
      const assignment = store[truckId];
      if (!assignment) throw new Error('Dla tego pojazdu nie ma zapisanej trasy.');
      if (body.action === 'start' && ['planned', 'paused'].includes(assignment.status)) {
        assignment.startedAt = Date.now() - assignment.progressMeters / (assignment.speedKmh / 3.6) * 1000;
        assignment.status = 'running';
      } else if (body.action === 'pause' && assignment.status === 'running') {
        if (!Number.isFinite(body.progressMeters)) throw new Error('Brak poprawnej pozycji postępu trasy.');
        assignment.progressMeters = Math.max(0, Math.min(assignment.distanceMeters, body.progressMeters));
        assignment.startedAt = null;
        assignment.status = 'paused';
      } else if (!['start', 'pause'].includes(body.action)) {
        throw new Error('Nieobsługiwana operacja sterowania.');
      }
      assignment.updatedAt = new Date().toISOString();
      await writeEncryptedAssignments(store);
      return { assignment: clone(assignment) };
    }
    if (route && method === 'DELETE') {
      if (!store[truckId]) throw new Error('Dla tego pojazdu nie ma zapisanej trasy.');
      delete store[truckId];
      await writeEncryptedAssignments(store);
      return { deleted: true, truckId };
    }
    throw new Error('Ta operacja nie jest dostępna.');
  }

  async function request(url, options = {}) {
    const parsed = new URL(url, window.location.origin);
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    if (parsed.pathname === '/api/backup/export' && method === 'GET') {
      requireSession();
      const credential = await readRecord('credential');
      if (!credential) throw new Error('Nie skonfigurowano lokalnego dostępu.');
      await readAssignments();
      const encryptedFleetAssignments = await readRecord('fleet-assignments-encrypted');
      return {
        format: 'agi-app-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
          credential,
          encryptedFleetAssignments
        }
      };
    }
    if (parsed.pathname === '/api/backup/import' && method === 'POST') {
      requireSession();
      await writeBackup(validateBackup(body));
      return { imported: true };
    }
    if (parsed.pathname === '/api/auth/status' && method === 'GET') {
      return { configured: Boolean(await readRecord('credential')) };
    }
    if (parsed.pathname === '/api/login' && method === 'POST') return login(body);
    if (parsed.pathname === '/api/logout' && method === 'POST') {
      activeSession = undefined;
      encryptionKey = undefined;
      localStorage.removeItem(sessionKey);
      return null;
    }
    if (parsed.pathname === '/api/session' && method === 'GET') {
      const current = session();
      if (!current) throw new Error('Nie zalogowano.');
      return { authenticated: true, user: current.user, authorizedServers: [] };
    }
    if (parsed.pathname.startsWith('/api/fleet/dispatch')) return dispatch(parsed.pathname, method, body);
    requireSession();
    if (parsed.pathname === '/api/servers' && method === 'GET') {
      return {
        generatedAt: new Date().toISOString(),
        servers: areaNames.map((_, index) => {
          const server = generateServerData(index);
          return { ...server, clients: [], transactions: [], keyId: 'PROTECTED' };
        })
      };
    }
    const serverMatch = parsed.pathname.match(/^\/api\/servers\/(\d{2})$/);
    if (serverMatch && method === 'GET') {
      const index = Number(serverMatch[1]) - 1;
      if (index < 0 || index >= areaNames.length) throw new Error('Nie znaleziono obszaru operacyjnego.');
      return { generatedAt: new Date().toISOString(), server: generateServerData(index) };
    }
    if (parsed.pathname === '/api/servers/01/purchases' && method === 'GET') return purchasePage(parsed.searchParams);
    const purchaseMatch = parsed.pathname.match(/^\/api\/servers\/01\/purchases\/(AG-TX-\d{8})$/);
    if (purchaseMatch && method === 'GET') {
      const row = Number(purchaseMatch[1].slice(-8)) - 1;
      if (row < 0 || row >= purchaseCount) throw new Error('Nie znaleziono transakcji.');
      return purchaseDetail(row);
    }
    throw new Error('Żądana funkcja nie jest dostępna w trybie lokalnym.');
  }

  window.agiOfflineApi = { request };
})();
