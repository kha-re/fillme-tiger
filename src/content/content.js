// Content scripts are injected as classic scripts by the browser. Keep this
// file self-contained instead of importing the module-based polyfill bundle.
const extensionApi = globalThis.browser || globalThis.chrome;

const LOADED_FLAG = '__tigerFillerContentScriptLoaded';

if (!window[LOADED_FLAG]) {
  window[LOADED_FLAG] = true;

  const FIELD_ALIASES = {
    name: ['touristname', 'visitorname', 'travellername', 'travelername', 'passengername', 'fullname', 'personname'],
    gender: ['gender', 'sex'],
    age: ['age'],
    fatherHusbandName: ['fatherhusband', 'fathername', 'husbandname', 'guardianname', 'parentname'],
    nationality: ['nationality', 'country'],
    idProof: ['idproof', 'identityproof', 'prooftype', 'documenttype', 'idtype'],
    idProofNo: ['idproofno', 'idproofnumber', 'identityno', 'documentnumber', 'proofnumber', 'idnumber', 'idno'],
  };

  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const suffixFor = index => (index === 0 ? '' : String(index - 1));

  function getKnownSelector(kind, index) {
    const suffix = suffixFor(index);
    const selectors = {
      name: `#txtVisitorsNameFull${suffix}`,
      gender: `#drpGenderfULL${suffix}`,
      age: `#txtAgefULL${suffix}`,
      fatherHusbandName: `#txtFatherHusbandNamefULL${suffix}`,
      nationality: `#DrpNationalityfULL${suffix}`,
      idProof: `#textIdProoffULL${suffix}`,
      idProofNo: `#textIdProofNofULL${suffix}`,
    };
    return selectors[kind];
  }

  function getLabelText(control) {
    const id = control.id;
    const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const row = control.closest('tr, fieldset, [role="row"], .person, .visitor, .tourist, .traveller, .traveler');
    return [
      control.id,
      control.name,
      control.getAttribute('placeholder'),
      control.getAttribute('aria-label'),
      label?.textContent,
      row?.textContent,
    ].join(' ');
  }

  function isUsable(control) {
    return control
      && !control.disabled
      && !control.readOnly
      && control.type !== 'hidden'
      && control.type !== 'submit'
      && control.type !== 'button';
  }

  function matchesKind(control, kind) {
    if (!isUsable(control)) return false;
    const descriptor = normalize(getLabelText(control));
    const aliases = FIELD_ALIASES[kind];
    if (kind === 'idProof' && /(no|number|num|serial)/.test(descriptor) && descriptor.includes('idproof')) return false;
    return aliases.some(alias => descriptor.includes(alias));
  }

  function genericCandidates(kind) {
    return [...document.querySelectorAll('input, select, textarea')].filter(control => matchesKind(control, kind));
  }

  function findControl(kind, index) {
    const known = document.querySelector(getKnownSelector(kind, index));
    if (known) return known;
    return genericCandidates(kind)[index] || null;
  }

  function chooseSelectValue(control, value) {
    const wanted = normalize(value);
    const options = [...control.options];
    const option = options.find(item => normalize(item.value) === wanted)
      || options.find(item => normalize(item.textContent) === wanted)
      || options.find(item => normalize(item.textContent).includes(wanted) || wanted.includes(normalize(item.textContent)));
    return option?.value ?? value;
  }

  function setControlValue(control, value, overwrite) {
    if (!control || !isUsable(control) || (!overwrite && control.value)) return false;

    const nextValue = control.tagName === 'SELECT' ? chooseSelectValue(control, value) : value;
    const prototype = control.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    descriptor?.set?.call(control, nextValue ?? '');
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    control.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function hasProfileData(person) {
    return Boolean(person?.name || person?.age || person?.fatherHusbandName || person?.idProofNo);
  }

  function fillProfiles(people, overwrite = true) {
    if (!Array.isArray(people) || people.length === 0) {
      return { ok: false, error: 'No profiles were supplied.' };
    }

    const missing = new Set();
    let filled = 0;
    const fields = ['name', 'gender', 'age', 'fatherHusbandName', 'nationality', 'idProof', 'idProofNo'];

    people.slice(0, 6).forEach((person, personIndex) => {
      if (!hasProfileData(person)) return;

      fields.forEach(field => {
        const control = findControl(field, personIndex);
        if (!control) {
          missing.add(`${field} ${personIndex + 1}`);
          return;
        }
        if (setControlValue(control, person[field], overwrite)) filled += 1;
      });
    });

    return { ok: true, filled, missing: [...missing] };
  }

  function hasCompatibleForm() {
    const knownFields = document.querySelectorAll('[id^="txtVisitorsNameFull"], [id^="textIdProofNofULL"]');
    if (knownFields.length >= 2) return true;

    const pageText = normalize(document.body?.innerText);
    const hasFormLabels = ['touristname', 'nationality', 'idproof'].every(label => pageText.includes(label));
    return hasFormLabels
      && ['name', 'gender', 'age', 'nationality', 'idProof', 'idProofNo']
        .every(kind => genericCandidates(kind).length >= 2);
  }

  async function autoFillIfEnabled() {
    const saved = await getStorage(['tigerFillerProfiles', 'tigerFillerAutoFill']);
    if (!saved.tigerFillerAutoFill || !hasCompatibleForm()) return;
    fillProfiles(saved.tigerFillerProfiles, false);
  }

  function getStorage(keys) {
    if (!extensionApi?.storage?.local) return Promise.resolve({});

    let result;
    try {
      result = extensionApi.storage.local.get(keys);
    } catch {
      result = null;
    }
    if (result && typeof result.then === 'function') return result;

    return new Promise((resolve, reject) => {
      extensionApi.storage.local.get(keys, value => {
        const error = extensionApi.runtime?.lastError;
        if (error) reject(new Error(error.message));
        else resolve(value || {});
      });
    });
  }

  extensionApi?.runtime?.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.action !== 'fillProfiles') return undefined;
    sendResponse(fillProfiles(message.people, message.overwrite !== false));
    return false;
  });

  const startAutoFill = () => {
    autoFillIfEnabled().catch(() => undefined);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startAutoFill, { once: true });
  } else {
    startAutoFill();
  }
}
