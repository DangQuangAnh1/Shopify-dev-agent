// Every section file in a pulled theme with its real admin-facing name (schema "name", translation
// resolved), where it may be placed (template list / section group), and which section groups
// already use it. Unlike audit-section.js's buildSectionNameIndex (a name -> type Map, so a second
// file sharing an admin name overwrites the first), this keeps every entry: Eurus has two
// "Collection banner" files that only their template restriction tells apart.
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('./cli');
const { extractSchema } = require('./validate-section');
const { loadLocaleMap, resolveKey } = require('./locale-resolve');

const COMMENT_HEADER = /^\s*\/\*[\s\S]*?\*\//;

function readGroupMembership(themeDir) {
  const groups = new Map(); // type -> ["header-group", ...]
  const sectionsDir = path.join(themeDir, 'sections');
  for (const file of fs.readdirSync(sectionsDir).filter((f) => f.endsWith('-group.json'))) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(sectionsDir, file), 'utf8').replace(COMMENT_HEADER, ''));
      const group = file.replace(/\.json$/, '');
      for (const section of Object.values(data.sections || {})) {
        if (!groups.has(section.type)) groups.set(section.type, []);
        if (!groups.get(section.type).includes(group)) groups.get(section.type).push(group);
      }
    } catch {
      // A malformed group file shouldn't hide every other section.
    }
  }
  return groups;
}

// type -> base template names whose templates/*.json use it ("product" for product.pre-order.json).
function readTemplateUsage(themeDir) {
  const usage = new Map();
  const dir = path.join(themeDir, 'templates');
  if (!fs.existsSync(dir)) return usage;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(COMMENT_HEADER, ''));
      const base = file.split('.')[0];
      for (const section of Object.values(data.sections || {})) {
        if (!usage.has(section.type)) usage.set(section.type, []);
        if (!usage.get(section.type).includes(base)) usage.get(section.type).push(base);
      }
    } catch {
      // skip unreadable template
    }
  }
  return usage;
}

function listSections(store, themeId) {
  const themeDir = getThemeDir(store, themeId);
  const sectionsDir = path.join(themeDir, 'sections');
  const localeMap = loadLocaleMap(store, themeId);
  const groups = readGroupMembership(themeDir);
  const templateUsage = readTemplateUsage(themeDir);
  const out = [];
  for (const file of fs.readdirSync(sectionsDir).filter((f) => f.endsWith('.liquid'))) {
    const type = file.replace(/\.liquid$/, '');
    const schema = extractSchema(store, themeId, type);
    if (!schema) continue;
    const name = schema.name && schema.name.startsWith('t:') ? resolveKey(localeMap, schema.name) : schema.name;
    out.push({
      type,
      name: name || null,
      templates: schema.templates || schema.enabled_on?.templates || null,
      enabledGroups: schema.enabled_on?.groups || null,
      disabledTemplates: schema.disabled_on?.templates || null,
      usedInGroups: groups.get(type) || [],
      usedInTemplates: templateUsage.get(type) || [],
    });
  }
  return out;
}

// true / false, or null when the page's template isn't known. Schemas rarely restrict `main-*`
// sections (and layout-only files like `gift-card-header`), but each belongs to one page type: allow
// one only where the theme's own templates/*.json use it (main-blog → blog, main-article → article).
function allowedOnTemplate(section, template) {
  if (!template) return null;
  const base = template.split('.')[0];
  if (/^(main-|gift-card-)/.test(section.type)) return section.usedInTemplates.includes(base);
  if (section.disabledTemplates && section.disabledTemplates.includes(base)) return false;
  if (section.templates) return section.templates.includes(base) || section.templates.includes('*');
  if (section.enabledGroups) return false; // enabled_on lists groups only → never on a template
  return true;
}

module.exports = { listSections, allowedOnTemplate };
