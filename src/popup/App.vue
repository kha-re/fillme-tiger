<template>
  <main class="app-shell">
    <header class="app-header">
      <div>
        <p class="eyebrow">Browser extension</p>
        <h1>Tourist profiles</h1>
        <p class="subtitle">Save up to six people and fill a compatible form in one click.</p>
      </div>
      <span class="profile-count">{{ filledProfileCount }}/6</span>
    </header>

    <section class="toolbar" aria-label="Form actions">
      <button class="primary" type="button" :disabled="busy" @click="fillCurrentPage">
        {{ busy ? 'Filling…' : 'Fill current page' }}
      </button>
      <label class="auto-fill">
        <input v-model="autoFill" type="checkbox" @change="saveSettings" />
        <span>Auto-fill compatible pages</span>
      </label>
    </section>

    <p v-if="status.message" class="status" :class="status.kind" role="status">
      {{ status.message }}
    </p>

    <section class="profile-list" aria-label="Tourist profiles">
      <article v-for="(person, index) in people" :key="index" class="profile-card">
        <div class="profile-heading">
          <h2>Person {{ index + 1 }}</h2>
          <span v-if="isComplete(person)" class="complete">Ready</span>
        </div>

        <label class="field field-wide">
          <span>Tourist name</span>
          <input v-model.trim="person.name" type="text" autocomplete="off" placeholder="Full name" />
        </label>

        <div class="field-grid">
          <label class="field">
            <span>Gender</span>
            <select v-model="person.gender">
              <option value="">Select</option>
              <option value="M">Male</option>
              <option value="F">Female</option>
            </select>
          </label>

          <label class="field">
            <span>Age</span>
            <input
              v-model.trim="person.age"
              type="text"
              inputmode="numeric"
              maxlength="3"
              autocomplete="off"
              placeholder="Age"
            />
          </label>
        </div>

        <label class="field field-wide">
          <span>Father’s/Husband’s name</span>
          <input v-model.trim="person.fatherHusbandName" type="text" autocomplete="off" placeholder="Name" />
        </label>

        <label class="field field-wide">
          <span>Nationality</span>
          <input v-model.trim="person.nationality" type="text" autocomplete="off" placeholder="India" />
        </label>

        <div class="field-grid">
          <label class="field">
            <span>ID proof</span>
            <select v-model="person.idProof">
              <option value="">Select</option>
              <option value="Driving Licence">Driving Licence</option>
              <option value="PAN Card">PAN Card</option>
              <option value="VoterID Card">VoterID Card</option>
              <option value="Ration Card">Ration Card</option>
              <option value="Passport">Passport</option>
              <option value="Others">Others</option>
            </select>
          </label>

          <label class="field">
            <span>ID proof no.</span>
            <input v-model.trim="person.idProofNo" type="text" autocomplete="off" placeholder="Document number" />
          </label>
        </div>
      </article>
    </section>

    <footer class="app-footer">
      <button class="secondary" type="button" :disabled="busy" @click="saveProfiles">Save profiles</button>
      <span>Saved locally in this browser</span>
    </footer>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import browser from 'webextension-polyfill';

const STORAGE_KEYS = {
  people: 'tigerFillerProfiles',
  autoFill: 'tigerFillerAutoFill',
};

const createPerson = () => ({
  name: '',
  gender: '',
  age: '',
  fatherHusbandName: '',
  nationality: 'India',
  idProof: 'PAN Card',
  idProofNo: '',
});

const createPeople = () => Array.from({ length: 6 }, createPerson);
const people = reactive(createPeople());
const autoFill = ref(false);
const busy = ref(false);
const status = reactive({ message: '', kind: '' });

const filledProfileCount = computed(() => people.filter(person => person.name.trim()).length);

function normalizePeople(savedPeople) {
  const source = Array.isArray(savedPeople) ? savedPeople : [];
  return createPeople().map((fallback, index) => ({
    ...fallback,
    ...(source[index] || {}),
  }));
}

function isComplete(person) {
  return Boolean(person.name && person.gender && person.age && person.nationality && person.idProof && person.idProofNo);
}

function setStatus(message, kind = '') {
  status.message = message;
  status.kind = kind;
}

async function loadProfiles() {
  const saved = await browser.storage.local.get([STORAGE_KEYS.people, STORAGE_KEYS.autoFill]);
  const loadedPeople = normalizePeople(saved[STORAGE_KEYS.people]);
  loadedPeople.forEach((person, index) => Object.assign(people[index], person));
  autoFill.value = Boolean(saved[STORAGE_KEYS.autoFill]);
}

async function saveProfiles(showMessage = true) {
  await browser.storage.local.set({
    [STORAGE_KEYS.people]: people.map(person => ({ ...person })),
    [STORAGE_KEYS.autoFill]: autoFill.value,
  });
  if (showMessage) setStatus('Profiles saved.', 'success');
}

async function saveSettings() {
  await browser.storage.local.set({ [STORAGE_KEYS.autoFill]: autoFill.value });
  setStatus(autoFill.value ? 'Auto-fill enabled.' : 'Auto-fill disabled.', 'success');
}

async function fillCurrentPage() {
  busy.value = true;
  setStatus('Connecting to the current page…');
  let activeTab;

  try {
    await saveProfiles(false);
    [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!activeTab?.id) throw new Error('No active tab found.');

    const message = {
      action: 'fillProfiles',
      people: people.map(person => ({ ...person })),
      overwrite: true,
    };

    let result;
    try {
      result = await browser.tabs.sendMessage(activeTab.id, message);
    } catch (firstError) {
      if (!browser.scripting?.executeScript) throw firstError;
      await browser.scripting.executeScript({ target: { tabId: activeTab.id }, files: ['content.js'] });
      result = await browser.tabs.sendMessage(activeTab.id, message);
    }

    if (!result?.ok) throw new Error(result?.error || 'This page could not be filled.');

    const missing = result.missing?.length ? ` Missing: ${result.missing.join(', ')}.` : '';
    setStatus(`Filled ${result.filled} field${result.filled === 1 ? '' : 's'}.${missing}`, result.filled ? 'success' : 'warning');
  } catch (error) {
    const url = activeTab?.url || '';
    if (url.startsWith('file:')) {
      setStatus('Chrome blocked this local file. Enable “Allow access to file URLs” for the extension, then reload the file.', 'error');
    } else if (/^(chrome|edge|about|moz-extension|chrome-extension):/i.test(url)) {
      setStatus('Browser-protected pages cannot be filled. Open the booking form or another normal web page.', 'error');
    } else {
      setStatus('The page script was unavailable. Reload the extension and this page, then try again.', 'error');
    }
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  try {
    await loadProfiles();
  } catch {
    setStatus('Profiles could not be loaded.', 'error');
  }
});
</script>

<style>
:root {
  color: #17202a;
  background: #f4f7fb;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
}

* {
  box-sizing: border-box;
}

body {
  width: 460px;
  min-width: 460px;
  margin: 0;
  background: #f4f7fb;
}

button,
input,
select {
  font: inherit;
}

button {
  border: 0;
  cursor: pointer;
}

button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.app-shell {
  display: flex;
  min-height: 620px;
  max-height: 720px;
  flex-direction: column;
}

.app-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 22px 16px;
  color: white;
  background: linear-gradient(135deg, #174b7a, #227c75);
}

.eyebrow {
  margin: 0 0 4px;
  color: #b8dfdf;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}

h1,
h2,
p {
  margin-top: 0;
}

h1 {
  margin-bottom: 5px;
  font-size: 22px;
  line-height: 1.1;
}

.subtitle {
  max-width: 330px;
  margin-bottom: 0;
  color: #e0f0f2;
  font-size: 12px;
  line-height: 1.4;
}

.profile-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  height: 42px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 50%;
  color: white;
  font-weight: 700;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 22px;
  border-bottom: 1px solid #e2e8f0;
  background: white;
}

.primary,
.secondary {
  border-radius: 7px;
  font-weight: 700;
}

.primary {
  padding: 10px 14px;
  color: white;
  background: #176b67;
  box-shadow: 0 2px 5px rgba(23, 107, 103, 0.2);
}

.primary:hover {
  background: #125852;
}

.auto-fill {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #526170;
  font-size: 12px;
  line-height: 1.25;
}

.auto-fill input {
  accent-color: #176b67;
}

.status {
  margin: 0;
  padding: 9px 22px;
  color: #536171;
  background: #eef3f7;
  font-size: 12px;
  line-height: 1.35;
}

.status.success {
  color: #176b67;
  background: #e9f7f3;
}

.status.warning {
  color: #875f08;
  background: #fff6db;
}

.status.error {
  color: #a33232;
  background: #fff0f0;
}

.profile-list {
  display: grid;
  gap: 10px;
  overflow-y: auto;
  padding: 14px 14px 18px;
}

.profile-card {
  padding: 14px;
  border: 1px solid #e0e7ef;
  border-radius: 10px;
  background: white;
  box-shadow: 0 2px 8px rgba(25, 45, 70, 0.04);
}

.profile-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 11px;
}

h2 {
  margin-bottom: 0;
  color: #2c455e;
  font-size: 14px;
}

.complete {
  color: #176b67;
  font-size: 11px;
  font-weight: 700;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.field {
  display: grid;
  gap: 5px;
  margin-bottom: 10px;
  color: #546271;
  font-size: 11px;
  font-weight: 700;
}

.field input,
.field select {
  width: 100%;
  min-height: 34px;
  padding: 7px 9px;
  border: 1px solid #cbd6e2;
  border-radius: 6px;
  color: #17202a;
  background: #fbfcfe;
  outline: none;
}

.field input:focus,
.field select:focus {
  border-color: #227c75;
  box-shadow: 0 0 0 2px rgba(34, 124, 117, 0.12);
}

.app-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 22px;
  border-top: 1px solid #e2e8f0;
  color: #6b7886;
  background: white;
  font-size: 11px;
}

.secondary {
  padding: 8px 11px;
  color: #31516b;
  background: #eaf1f7;
}
</style>
