/**
 * SchemaExpertify Studio — Enterprise AI Manifest Creator
 * https://schemaexpertify.com/
 * Pure vanilla JS · live llms.txt / llms-full.txt generation
 */
(function () {
  'use strict';

  const COPY_RESET_MS = 2000;
  const SCHEMAEXPERTIFY_URL = 'https://schemaexpertify.com/';

  const els = {
    siteName: document.getElementById('site-name'),
    rootUrl: document.getElementById('root-url'),
    mainSummary: document.getElementById('main-summary'),
    extendedDetails: document.getElementById('extended-details'),
    docsLabel: document.getElementById('docs-label'),
    docsUrl: document.getElementById('docs-url'),
    blogLabel: document.getElementById('blog-label'),
    blogUrl: document.getElementById('blog-url'),
    apiLabel: document.getElementById('api-label'),
    apiUrl: document.getElementById('api-url'),
    allowScrapers: document.getElementById('allow-scrapers'),
    allowTraining: document.getElementById('allow-training'),
    allowGptbot: document.getElementById('allow-gptbot'),
    allowClaude: document.getElementById('allow-claude'),
    allowGoogleExtended: document.getElementById('allow-google-extended'),
    manifestOutput: document.getElementById('manifest-output'),
    previewFilename: document.getElementById('preview-filename'),
    formatBadge: document.getElementById('format-badge'),
    charCount: document.getElementById('char-count'),
    lineCount: document.getElementById('line-count'),
    copyBtn: document.getElementById('copy-btn'),
    copyBtnText: document.getElementById('copy-btn-text'),
    fullDetailsGroup: document.getElementById('full-details-group'),
    formatRadios: document.querySelectorAll('input[name="manifest-type"]'),
  };

  let copyResetTimer = null;

  /**
   * Resolve relative paths against root URL.
   * @param {string} root
   * @param {string} pathOrUrl
   * @returns {string}
   */
  function resolveUrl(root, pathOrUrl) {
    const trimmed = (pathOrUrl || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/+$/, '') || trimmed;
    const base = (root || '').trim().replace(/\/+$/, '');
    if (!base) return trimmed.startsWith('/') ? trimmed : '/' + trimmed;
    const path = trimmed.startsWith('/') ? trimmed : '/' + trimmed;
    return base + path;
  }

  /**
   * llmstxt.org markdown mirror URL (.md / index.html.md).
   * @param {string} url
   * @returns {string}
   */
  function toMarkdownMirror(url) {
    if (!url || url.endsWith('.md')) return url;
    if (/\/$/.test(url)) return url + 'index.html.md';
    if (/\.[a-z0-9]+$/i.test(url)) return url + '.md';
    return url + '/index.html.md';
  }

  /**
   * @returns {'llms'|'llms-full'}
   */
  function getManifestType() {
    const checked = document.querySelector('input[name="manifest-type"]:checked');
    return checked && checked.value === 'llms-full' ? 'llms-full' : 'llms';
  }

  /**
   * Build robots-style allow/disallow line.
   * @param {boolean} allowed
   * @returns {string}
   */
  function policyVerb(allowed) {
    return allowed ? 'Allow' : 'Disallow';
  }

  /**
   * Generate User-agent policy markdown block.
   * @param {object} state
   * @returns {string}
   */
  function buildUserAgentPolicy(state) {
    const lines = [];
    lines.push('## AI Crawler Policy');
    lines.push('');
    lines.push('> Machine-readable crawler directives. Complements `robots.txt` for AI systems.');
    lines.push('');
    lines.push('```');
    lines.push('# Global defaults');
    lines.push(`User-agent: *`);
    lines.push(`${policyVerb(state.allowScrapers)}: /`);
    lines.push(`Allow-Training: ${state.allowTraining ? 'yes' : 'no'}`);
    lines.push('');
    lines.push('# OpenAI');
    lines.push('User-agent: GPTBot');
    lines.push(`${policyVerb(state.allowGptbot && state.allowScrapers)}: /`);
    lines.push(`Allow-Training: ${state.allowTraining && state.allowGptbot ? 'yes' : 'no'}`);
    lines.push('');
    lines.push('# Anthropic');
    lines.push('User-agent: Claude-Web');
    lines.push('User-agent: ClaudeBot');
    lines.push(`${policyVerb(state.allowClaude && state.allowScrapers)}: /`);
    lines.push(`Allow-Training: ${state.allowTraining && state.allowClaude ? 'yes' : 'no'}`);
    lines.push('');
    lines.push('# Google');
    lines.push('User-agent: Google-Extended');
    lines.push(`${policyVerb(state.allowGoogleExtended && state.allowScrapers)}: /`);
    lines.push(`Allow-Training: ${state.allowTraining && state.allowGoogleExtended ? 'yes' : 'no'}`);
    lines.push('```');
    lines.push('');
    lines.push('| Agent | Scraping | Training |');
    lines.push('| --- | --- | --- |');
    lines.push(`| * (General AI scrapers) | ${state.allowScrapers ? '✓ Allowed' : '✗ Blocked'} | ${state.allowTraining ? '✓ Allowed' : '✗ Denied'} |`);
    lines.push(`| GPTBot (OpenAI) | ${state.allowGptbot && state.allowScrapers ? '✓ Allowed' : '✗ Blocked'} | ${state.allowTraining && state.allowGptbot ? '✓ Allowed' : '✗ Denied'} |`);
    lines.push(`| Claude-Web / ClaudeBot | ${state.allowClaude && state.allowScrapers ? '✓ Allowed' : '✗ Blocked'} | ${state.allowTraining && state.allowClaude ? '✓ Allowed' : '✗ Denied'} |`);
    lines.push(`| Google-Extended | ${state.allowGoogleExtended && state.allowScrapers ? '✓ Allowed' : '✗ Blocked'} | ${state.allowTraining && state.allowGoogleExtended ? '✓ Allowed' : '✗ Denied'} |`);
    return lines.join('\n');
  }

  /**
   * Collect URL sections from mapped inputs.
   * @param {string} root
   * @returns {Array<{heading: string, links: Array<{title: string, url: string, note: string}>}>}
   */
  function collectSections(root) {
    const sections = [];
    const mappings = [
      { labelEl: els.docsLabel, urlEl: els.docsUrl, defaultLabel: 'Documentation', defaultNote: 'Technical documentation and guides' },
      { labelEl: els.blogLabel, urlEl: els.blogUrl, defaultLabel: 'Blog', defaultNote: 'Articles, updates, and editorial content' },
      { labelEl: els.apiLabel, urlEl: els.apiUrl, defaultLabel: 'API Reference', defaultNote: 'API endpoints, schemas, and integration reference' },
    ];

    mappings.forEach(function (map) {
      const rawUrl = map.urlEl.value.trim();
      if (!rawUrl) return;
      const heading = (map.labelEl.value.trim() || map.defaultLabel);
      const url = resolveUrl(root, rawUrl);
      const mdUrl = toMarkdownMirror(url);
      sections.push({
        heading: heading,
        links: [
          {
            title: heading + ' Index',
            url: url,
            note: map.defaultNote,
          },
          {
            title: heading + ' (Markdown)',
            url: mdUrl,
            note: 'LLM-friendly markdown variant per llmstxt.org',
          },
        ],
      });
    });

    return sections;
  }

  /**
   * Render H2 sections with link lists per llmstxt.org spec.
   * @param {Array} sections
   * @returns {string}
   */
  function renderResourceSections(sections) {
    if (!sections.length) return '';
    const blocks = [];
    blocks.push('## Sections');
    blocks.push('');
    sections.forEach(function (section) {
      blocks.push('### ' + section.heading);
      section.links.forEach(function (link) {
        blocks.push('- [' + link.title + '](' + link.url + '): ' + link.note);
      });
      blocks.push('');
    });
    return blocks.join('\n').trimEnd();
  }

  /**
   * llms-full.txt expanded content blocks.
   * @param {string} root
   * @param {Array} sections
   * @param {string} siteName
   * @returns {string}
   */
  function buildFullExpansion(root, sections, siteName) {
    const lines = [];
    lines.push('## Full Documentation Index');
    lines.push('');
    lines.push('> Expanded manifest (`llms-full.txt`) — includes deep links and markdown mirrors for comprehensive AI context.');
    lines.push('');

    if (root) {
      lines.push('- [Site Root](' + root + '): Primary entry point');
      lines.push('- [llms.txt](' + resolveUrl(root, '/llms.txt') + '): Condensed manifest overview');
    }

    sections.forEach(function (section) {
      lines.push('');
      lines.push('### ' + section.heading);
      section.links.forEach(function (link) {
        lines.push('- [' + link.title + '](' + link.url + '): ' + link.note);
        if (link.url && !link.url.endsWith('.md')) {
          const ctxUrl = toMarkdownMirror(link.url);
          lines.push('- [' + link.title + ' — Full Context](' + ctxUrl + '): Complete page content for LLM ingestion');
        }
      });
    });

    lines.push('');
    lines.push('## Optional');
    lines.push('');
    lines.push('- [Sitemap](' + resolveUrl(root, '/sitemap.xml') + '): Complete URL index (skip if context-limited)');
    lines.push('- [robots.txt](' + resolveUrl(root, '/robots.txt') + '): Crawler access permissions');

    return lines.join('\n');
  }

  /**
   * Main manifest synthesis.
   * @returns {string}
   */
  function generateManifest() {
    const type = getManifestType();
    const siteName = els.siteName.value.trim() || 'Your Site Name';
    const root = els.rootUrl.value.trim();
    const summary = els.mainSummary.value.trim();
    const extended = els.extendedDetails.value.trim();

    const state = {
      allowScrapers: els.allowScrapers.checked,
      allowTraining: els.allowTraining.checked,
      allowGptbot: els.allowGptbot.checked,
      allowClaude: els.allowClaude.checked,
      allowGoogleExtended: els.allowGoogleExtended.checked,
    };

    const sections = collectSections(root);
    const parts = [];

    parts.push('# ' + siteName);
    parts.push('');

    if (summary) {
      parts.push('> ' + summary.split('\n').join('\n> '));
      parts.push('');
    } else {
      parts.push('> Add a summary describing your site for AI models.');
      parts.push('');
    }

    if (type === 'llms-full' && extended) {
      extended.split(/\n\n+/).forEach(function (para) {
        const p = para.trim();
        if (p) parts.push(p);
      });
      parts.push('');
    } else if (type === 'llms' && summary && summary.length < 200) {
      parts.push('This manifest helps AI assistants understand **' + siteName + '** efficiently. Key resources are organized below for inference and retrieval.');
      parts.push('');
    }

    if (root) {
      parts.push('**Canonical URL:** ' + root);
      parts.push('');
    }

    const resourceBlock = renderResourceSections(sections);
    if (resourceBlock) {
      parts.push(resourceBlock);
      parts.push('');
    }

    if (sections.length === 0 && (els.docsUrl.value.trim() || els.blogUrl.value.trim() || els.apiUrl.value.trim())) {
      /* partial — shouldn't happen if collectSections works */
    } else if (sections.length === 0) {
      parts.push('## Resources');
      parts.push('');
      parts.push('_Add Documentation, Blog, or API URLs in the left panel to populate structured sections._');
      parts.push('');
    }

    parts.push(buildUserAgentPolicy(state));

    if (type === 'llms-full') {
      parts.push('');
      parts.push(buildFullExpansion(root, sections, siteName));
    }

    if (type === 'llms' && sections.length > 0) {
      parts.push('');
      parts.push('## Optional');
      parts.push('');
      parts.push('_Secondary resources — safe to omit when context is limited._');
      sections.forEach(function (section) {
        const first = section.links[0];
        if (first) {
          parts.push('- [' + first.title + '](' + first.url + ')');
        }
      });
    }

    const specLabel = type === 'llms-full' ? 'llms-full.txt Specification' : 'llms.txt Specification';
    parts.push('');
    parts.push('---');
    parts.push(
      '_Generated by SchemaExpertify Studio · [' +
        specLabel +
        '](' +
        SCHEMAEXPERTIFY_URL +
        ')_'
    );

    return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /**
   * Update preview UI.
   */
  function updatePreview() {
    const type = getManifestType();
    const filename = type === 'llms-full' ? 'llms-full.txt' : 'llms.txt';
    const markdown = generateManifest();

    els.manifestOutput.textContent = markdown;
    els.previewFilename.textContent = filename;
    els.formatBadge.textContent = filename;

    const chars = markdown.length;
    const lines = markdown.split('\n').length;
    els.charCount.textContent = chars.toLocaleString() + ' characters';
    els.lineCount.textContent = lines.toLocaleString() + ' lines';

    if (els.fullDetailsGroup) {
      els.fullDetailsGroup.classList.toggle('collapsed', type !== 'llms-full');
    }
  }

  /**
   * Copy manifest to clipboard with feedback.
   */
  async function copyManifest() {
    const text = els.manifestOutput.textContent;
    const btn = els.copyBtn;
    const label = els.copyBtnText;

    function setState(className, message) {
      btn.classList.remove('copied', 'error');
      if (className) btn.classList.add(className);
      label.textContent = message;
    }

    function scheduleReset() {
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(function () {
        btn.classList.remove('copied', 'error');
        label.textContent = 'Copy Manifest';
        copyResetTimer = null;
      }, COPY_RESET_MS);
    }

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('execCommand failed');
      }
      setState('copied', 'Copied! ✓');
      scheduleReset();
    } catch (err) {
      setState('error', 'Copy failed');
      scheduleReset();
    }
  }

  /**
   * Bind all listeners.
   */
  function init() {
    const inputs = [
      els.siteName,
      els.rootUrl,
      els.mainSummary,
      els.extendedDetails,
      els.docsLabel,
      els.docsUrl,
      els.blogLabel,
      els.blogUrl,
      els.apiLabel,
      els.apiUrl,
      els.allowScrapers,
      els.allowTraining,
      els.allowGptbot,
      els.allowClaude,
      els.allowGoogleExtended,
    ];

    inputs.forEach(function (el) {
      if (!el) return;
      const event = el.type === 'checkbox' || el.type === 'radio' ? 'change' : 'input';
      el.addEventListener(event, updatePreview);
    });

    els.formatRadios.forEach(function (radio) {
      radio.addEventListener('change', updatePreview);
    });

    els.copyBtn.addEventListener('click', copyManifest);

    updatePreview();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
