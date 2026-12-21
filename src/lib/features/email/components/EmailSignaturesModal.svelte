<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { dev } from '$app/environment';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    Check,
    Clock,
    Construction,
    Eye,
    Loader2,
    PenSquare,
    Plus,
    RotateCcw,
    Star,
    Trash2,
    Upload,
    X
  } from 'lucide-svelte';
  import {
    createEmailSignature,
    deleteEmailSignature,
    getEmailSignatures,
    resolveSignatureAssetUrls,
    setDefaultEmailSignature,
    updateEmailSignature,
    uploadEmailSignatureImage,
    type ConnectedEmailAccount,
    type EmailSignature
  } from '$lib/features/email/api/email-api';

  interface Props {
    signatures: EmailSignature[];
    accounts: ConnectedEmailAccount[];
    activeAccountId: number | null;
    defaultDisplayName: string;
    defaultEmailAddress: string;
    onClose: () => void;
    onChanged: (updatedList: EmailSignature[], message?: string) => void;
  }

  let {
    signatures,
    accounts,
    activeAccountId,
    defaultDisplayName,
    defaultEmailAddress,
    onClose,
    onChanged
  }: Props = $props();

  const DEFAULT_TEXAS_BADGE = '/email-signature-assets/texas-ring-badge.png';
  const DEFAULT_SERVICES = 'FLIGHT TICKETS | HOLIDAY PACKAGES | VISA SERVICES | GLOBAL VISA SERVICES | TRANSPORTATION | CRUISE HOLIDAYS | DISNEYLAND | GCC VISA SERVICES';
  const DEFAULT_ADDRESS = 'Al Matrook Building\n7th floor, Diplomatic Area,\nKingdom of Bahrain';
  const DEFAULT_BRANCH_1 = 'Gudaibiya Panda tower\nOffice No 120\nKingdom of Bahrain\ninfo@texastravelsbh.com';
  const DEFAULT_BRANCH_2 = 'Texas Holidays company\nSaudi, Khobar, Saudi Arabia\n+966 549310824\ninfo@texastravelsbh.com';

  let editingId = $state<number | null>(null);
  let name = $state('');
  let userEmailAccountId = $state<string>('');
  let isDefault = $state(true);
  let includeOnNew = $state(true);
  let includeOnReply = $state(true);

  let htmlBody = $state('');
  let textBody = $state('');

  // Corporate Texas Signature Builder fields
  let bFullName = $state('');
  let bJobTitle = $state('');
  let bAddress = $state(DEFAULT_ADDRESS);
  let bPhone1 = $state('+973 77990010');
  let bPhone2 = $state('+973 346 01060');
  let bEmail1 = $state('');
  let bEmail2 = $state('info@texastravelsbh.com');
  let bWebsite = $state('www.texastravelsbh.com');
  let bShowBranches = $state(true);
  let bBranch1 = $state(DEFAULT_BRANCH_1);
  let bBranch2 = $state(DEFAULT_BRANCH_2);
  let bServices = $state(DEFAULT_SERVICES);
  let bShowSocials = $state(true);
  let bShowBadges = $state(true);
  let bAccentColor = $state('#4f2d87');
  let bLogoUrl = $state(DEFAULT_TEXAS_BADGE);

  let bFacebookUrl = $state('https://www.facebook.com');
  let bInstagramUrl = $state('https://www.instagram.com');
  let bLinkedinUrl = $state('https://www.linkedin.com');
  let bXUrl = $state('https://x.com');
  let bTiktokUrl = $state('https://www.tiktok.com');
  let bSocialWebUrl = $state('https://www.texastravelsbh.com');
  let showSocialLinksConfig = $state(false);

  let saving = $state(false);
  let uploadingImg = $state(false);
  let deletingId = $state<number | null>(null);
  let errorMsg = $state('');

  const ACCENT_PRESETS = ['#4f2d87', '#573c96', '#2563eb', '#0f766e', '#1e293b'];

  function escapeHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeUrl(url: string): string {
    const trimmed = url.trim();
    if (!trimmed) return 'https://www.texastravelsbh.com';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }

  function renderLinesHtml(raw: string, accentColor: string): string {
    return raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
      .map(line => {
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line)) {
          const esc = escapeHtml(line);
          return `<div><a href="mailto:${esc}" style="color:#111827;text-decoration:none;">${esc}</a></div>`;
        }
        if (/^\+?[\d\s()-]{6,}$/.test(line)) {
          const esc = escapeHtml(line);
          const tel = escapeHtml(line.replace(/[^\d+]/g, ''));
          return `<div><a href="tel:${tel}" style="color:#111827;text-decoration:none;">${esc}</a></div>`;
        }
        return `<div>${escapeHtml(line)}</div>`;
      })
      .join('');
  }

  function encodeMetaComment(): string {
    const payload = {
      bFullName,
      bJobTitle,
      bAddress,
      bPhone1,
      bPhone2,
      bEmail1,
      bEmail2,
      bWebsite,
      bShowBranches,
      bBranch1,
      bBranch2,
      bServices,
      bShowSocials,
      bShowBadges,
      bAccentColor,
      bLogoUrl,
      bFacebookUrl,
      bInstagramUrl,
      bLinkedinUrl,
      bXUrl,
      bTiktokUrl,
      bSocialWebUrl
    };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    return `<!--TXSIG:${b64}-->`;
  }

  function tryDecodeMetaComment(html: string): boolean {
    const match = html.match(/<!--TXSIG:([A-Za-z0-9+/=]+)-->/);
    if (!match) return false;
    try {
      const json = decodeURIComponent(escape(atob(match[1])));
      const d = JSON.parse(json);
      if (typeof d.bFullName === 'string') bFullName = d.bFullName;
      if (typeof d.bJobTitle === 'string') bJobTitle = d.bJobTitle;
      if (typeof d.bAddress === 'string') bAddress = d.bAddress;
      if (typeof d.bPhone1 === 'string') bPhone1 = d.bPhone1;
      if (typeof d.bPhone2 === 'string') bPhone2 = d.bPhone2;
      if (typeof d.bEmail1 === 'string') bEmail1 = d.bEmail1;
      if (typeof d.bEmail2 === 'string') bEmail2 = d.bEmail2;
      if (typeof d.bWebsite === 'string') bWebsite = d.bWebsite;
      if (typeof d.bShowBranches === 'boolean') bShowBranches = d.bShowBranches;
      if (typeof d.bBranch1 === 'string') bBranch1 = d.bBranch1;
      if (typeof d.bBranch2 === 'string') bBranch2 = d.bBranch2;
      if (typeof d.bServices === 'string') bServices = d.bServices;
      if (typeof d.bShowSocials === 'boolean') bShowSocials = d.bShowSocials;
      if (typeof d.bShowBadges === 'boolean') bShowBadges = d.bShowBadges;
      if (typeof d.bAccentColor === 'string') bAccentColor = d.bAccentColor;
      if (typeof d.bLogoUrl === 'string') bLogoUrl = d.bLogoUrl;
      if (typeof d.bFacebookUrl === 'string') bFacebookUrl = d.bFacebookUrl;
      if (typeof d.bInstagramUrl === 'string') bInstagramUrl = d.bInstagramUrl;
      if (typeof d.bLinkedinUrl === 'string') bLinkedinUrl = d.bLinkedinUrl;
      if (typeof d.bXUrl === 'string') bXUrl = d.bXUrl;
      if (typeof d.bTiktokUrl === 'string') bTiktokUrl = d.bTiktokUrl;
      if (typeof d.bSocialWebUrl === 'string') bSocialWebUrl = d.bSocialWebUrl;
      return true;
    } catch {
      return false;
    }
  }

  function generateSignature() {
    const fullName = (bFullName.trim() || defaultDisplayName || 'TEXAS TRAVELS REPRESENTATIVE').toUpperCase();
    const jobTitle = bJobTitle.trim();
    const purple = /^#[0-9a-f]{6}$/i.test(bAccentColor) ? bAccentColor : '#4f2d87';
    const cyan = '#16b8d0';
    const websiteDisplay = (bWebsite.trim() || 'www.texastravelsbh.com').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const websiteHref = normalizeUrl(bWebsite || 'https://www.texastravelsbh.com');
    const badgeSrc = bLogoUrl.trim() || DEFAULT_TEXAS_BADGE;
    const isCustomLogo = badgeSrc !== DEFAULT_TEXAS_BADGE;

    const socials = [
      { img: '/email-signature-assets/social-facebook.png', url: bFacebookUrl, alt: 'Facebook' },
      { img: '/email-signature-assets/social-instagram.png', url: bInstagramUrl, alt: 'Instagram' },
      { img: '/email-signature-assets/social-linkedin.png', url: bLinkedinUrl, alt: 'LinkedIn' },
      { img: '/email-signature-assets/social-x.png', url: bXUrl, alt: 'X' },
      { img: '/email-signature-assets/social-tiktok.png', url: bTiktokUrl, alt: 'TikTok' },
      { img: '/email-signature-assets/social-web.png', url: bSocialWebUrl || websiteHref, alt: 'Website' }
    ];

    const socialIconsHtml = bShowSocials
      ? `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-left:auto;"><tr>${socials
          .map(
            s =>
              `<td style="padding-left:4px;"><a href="${escapeHtml(normalizeUrl(s.url))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;"><img src="${s.img}" alt="${s.alt}" width="20" height="20" style="display:block;width:20px;height:20px;border:0;" /></a></td>`
          )
          .join('')}</tr></table>`
      : '';

    const phonesHtml = [bPhone1, bPhone2]
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => `<div><a href="tel:${escapeHtml(p.replace(/[^\d+]/g, ''))}" style="color:#111827;text-decoration:none;">${escapeHtml(p)}</a></div>`)
      .join('');

    const emailsHtml = [bEmail1, bEmail2]
      .map(em => em.trim())
      .filter(Boolean)
      .map(em => `<div><a href="mailto:${escapeHtml(em)}" style="color:#111827;text-decoration:none;">${escapeHtml(em)}</a></div>`)
      .join('');

    const headOfficeHtml = [
      renderLinesHtml(bAddress, purple),
      phonesHtml ? `<div style="margin-top:4px;">${phonesHtml}</div>` : '',
      emailsHtml ? `<div style="margin-top:4px;">${emailsHtml}</div>` : ''
    ]
      .filter(Boolean)
      .join('');

    const branch1Html = renderLinesHtml(bBranch1, purple);
    const branch2Html = renderLinesHtml(bBranch2, purple);

    const branchesColumnHtml = bShowBranches
      ? `<td style="width:1px;border-left:2px solid #0f172a;padding:0;">&nbsp;</td>
         <td style="padding:0 12px 0 14px;vertical-align:top;">
           <div style="font-size:10.5px;font-weight:800;letter-spacing:2.4px;color:#0f172a;text-align:center;margin:0 0 6px 0;text-transform:uppercase;">BRANCHES</div>
           <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
             <tr>
               <td style="padding-right:14px;vertical-align:top;font-size:11px;line-height:1.4;color:#111827;white-space:nowrap;">${branch1Html}</td>
               <td style="width:1px;border-left:2px solid #0f172a;padding:0;">&nbsp;</td>
               <td style="padding-left:14px;vertical-align:top;font-size:11px;line-height:1.4;color:#111827;white-space:nowrap;">${branch2Html}</td>
             </tr>
           </table>
         </td>`
      : '';

    const serviceItems = bServices
      .split('|')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => `<span style="color:#111827;font-weight:500;">${escapeHtml(s.toUpperCase())}</span>`);

    const servicesHtml = serviceItems.length > 0
      ? `<div style="margin-top:10px;font-size:9.5px;line-height:1.5;letter-spacing:0.2px;">${serviceItems.join(` <span style="color:${cyan};font-weight:700;">|</span> `)}</div>`
      : '';

    const badgesHtml = bShowBadges
      ? `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:8px;">
           <tr>
             <td style="padding-right:16px;vertical-align:middle;">
               <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                 <tr>
                   <td style="padding-right:5px;vertical-align:middle;"><img src="/email-signature-assets/badge-beta.png" alt="Beta Approved Agency" width="22" height="22" style="display:block;width:22px;height:22px;border:0;" /></td>
                   <td style="font-size:8.5px;font-weight:700;line-height:1.15;color:#0f172a;text-transform:uppercase;">BETA APPROVED<br/>AGENCY</td>
                 </tr>
               </table>
             </td>
             <td style="padding-right:16px;vertical-align:middle;">
               <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                 <tr>
                   <td style="padding-right:5px;vertical-align:middle;"><img src="/email-signature-assets/badge-travel.png" alt="Travel Agent" width="22" height="22" style="display:block;width:22px;height:22px;border:0;" /></td>
                   <td style="font-size:8.5px;font-weight:700;line-height:1.15;color:#0f172a;text-transform:uppercase;">TRAVEL<br/>AGENT</td>
                 </tr>
               </table>
             </td>
             <td style="vertical-align:middle;">
               <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                 <tr>
                   <td style="padding-right:5px;vertical-align:middle;"><img src="/email-signature-assets/badge-tour.png" alt="Tour Agent" width="22" height="22" style="display:block;width:22px;height:22px;border:0;" /></td>
                   <td style="font-size:8.5px;font-weight:700;line-height:1.15;color:#0f172a;text-transform:uppercase;">TOUR<br/>AGENT</td>
                 </tr>
               </table>
             </td>
           </tr>
         </table>`
      : '';

    const logoImgHtml = isCustomLogo
      ? `<img src="${escapeHtml(badgeSrc)}" alt="Company Logo" width="128" height="128" style="display:block;width:128px;height:128px;object-fit:contain;border-radius:50%;background:#ffffff;border:4px solid ${cyan};padding:8px;box-sizing:border-box;" />`
      : `<img src="${DEFAULT_TEXAS_BADGE}" alt="Texas Travel &amp; Tourism" width="136" height="136" style="display:block;width:136px;height:136px;border:0;" />`;

    htmlBody = [
      `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:820px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">`,
      `  <tr>`,
      `    <td style="padding:14px 10px 12px 18px;vertical-align:top;">`,
      `      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">`,
      `        <tr>`,
      `          <td style="vertical-align:top;padding-right:12px;">`,
      `            <div style="font-size:19px;font-weight:800;line-height:1.15;letter-spacing:0.4px;color:#0f172a;text-transform:uppercase;margin:0;">${escapeHtml(fullName)}</div>`,
      jobTitle ? `            <div style="font-size:13px;font-weight:400;line-height:1.3;color:#1e293b;margin:2px 0 0 0;">${escapeHtml(jobTitle)}</div>` : '',
      `          </td>`,
      `          <td style="vertical-align:top;text-align:right;padding-top:2px;">${socialIconsHtml}</td>`,
      `        </tr>`,
      `      </table>`,
      `      <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:12px;">`,
      `        <tr>`,
      `          <td style="padding-right:14px;vertical-align:top;font-size:11px;line-height:1.4;color:#111827;white-space:nowrap;">${headOfficeHtml}</td>`,
      `          ${branchesColumnHtml}`,
      `        </tr>`,
      `      </table>`,
      `      ${servicesHtml}`,
      `      ${badgesHtml}`,
      `    </td>`,
      `    <td width="166" style="width:166px;vertical-align:top;background-color:#ffffff;background:linear-gradient(84deg,#ffffff 38%,${purple} 38.6%);padding:0 0 10px 0;">`,
      `      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">`,
      `        <tr>`,
      `          <td align="right" style="padding:8px 12px 6px 8px;">`,
      `            <span style="display:inline-block;background-color:${purple};padding:2px 8px;border-radius:3px;">`,
      `              <a href="${escapeHtml(websiteHref)}" target="_blank" rel="noopener noreferrer" style="font-size:10px;font-weight:600;color:#ffffff;text-decoration:none;white-space:nowrap;">${escapeHtml(websiteDisplay)}</a>`,
      `            </span>`,
      `          </td>`,
      `        </tr>`,
      `        <tr>`,
      `          <td align="center" style="padding:6px 14px 4px 2px;">${logoImgHtml}</td>`,
      `        </tr>`,
      `      </table>`,
      `    </td>`,
      `  </tr>`,
      `</table>`,
      encodeMetaComment()
    ]
      .filter(Boolean)
      .join('\n');

    const textParts = [
      `${fullName}${jobTitle ? ` - ${jobTitle}` : ''}`,
      [bAddress.replace(/\r?\n/g, ', '), bPhone1.trim(), bPhone2.trim(), bEmail1.trim(), bEmail2.trim()].filter(Boolean).join(' | '),
      bShowBranches ? `Branches: ${bBranch1.replace(/\r?\n/g, ', ')} / ${bBranch2.replace(/\r?\n/g, ', ')}` : '',
      websiteDisplay
    ].filter(Boolean);
    textBody = textParts.join('\n');
  }

  function startNewSignature() {
    editingId = null;
    errorMsg = '';
    const activeAcc = accounts.find(a => a.id === activeAccountId);
    name = signatures.length === 0 ? 'Default Work Signature' : `Signature ${signatures.length + 1}`;
    userEmailAccountId = '';
    isDefault = signatures.length === 0;
    includeOnNew = true;
    includeOnReply = true;

    bFullName = activeAcc?.displayName || defaultDisplayName || '';
    bJobTitle = 'Travel Consultant';
    bAddress = DEFAULT_ADDRESS;
    bPhone1 = '+973 77990010';
    bPhone2 = '+973 346 01060';
    bEmail1 = activeAcc?.emailAddress || defaultEmailAddress || 'info@texastravelsbh.com';
    bEmail2 = bEmail1.toLowerCase() === 'info@texastravelsbh.com' ? '' : 'info@texastravelsbh.com';
    bWebsite = 'www.texastravelsbh.com';
    bShowBranches = true;
    bBranch1 = DEFAULT_BRANCH_1;
    bBranch2 = DEFAULT_BRANCH_2;
    bServices = DEFAULT_SERVICES;
    bShowSocials = true;
    bShowBadges = true;
    bAccentColor = '#4f2d87';
    bLogoUrl = DEFAULT_TEXAS_BADGE;
    bFacebookUrl = 'https://www.facebook.com';
    bInstagramUrl = 'https://www.instagram.com';
    bLinkedinUrl = 'https://www.linkedin.com';
    bXUrl = 'https://x.com';
    bTiktokUrl = 'https://www.tiktok.com';
    bSocialWebUrl = 'https://www.texastravelsbh.com';

    generateSignature();
  }

  function hydrateLegacyHtml(html: string, linkedAcc?: ConnectedEmailAccount) {
    const colorMatch = html.match(/border-left:\s*3px\s+solid\s+(#[0-9a-f]{6})/i);
    bAccentColor = colorMatch ? colorMatch[1] : '#4f2d87';
    const logoMatch = html.match(/<img\b[^>]*?\bsrc="([^"]+)"/i);
    bLogoUrl = logoMatch ? logoMatch[1] : DEFAULT_TEXAS_BADGE;
    const nameMatch = html.match(/font-size:\s*15px;font-weight:\s*700[^>]*>([^<]+)<\/div>/i);
    bFullName = nameMatch ? nameMatch[1].trim() : (linkedAcc?.displayName || defaultDisplayName || '');
    const emailMatch = html.match(/<a\s+href="mailto:([^"]+)"/i);
    bEmail1 = emailMatch ? emailMatch[1].trim() : (linkedAcc?.emailAddress || defaultEmailAddress || '');
  }

  function selectSignatureForEdit(sig: EmailSignature) {
    editingId = sig.id;
    errorMsg = '';
    name = sig.name;
    userEmailAccountId = sig.userEmailAccountId ? String(sig.userEmailAccountId) : '';
    isDefault = sig.isDefault;
    includeOnNew = sig.includeOnNew;
    includeOnReply = sig.includeOnReply;
    htmlBody = sig.htmlBody;
    textBody = sig.textBody || '';

    const linkedAcc = accounts.find(a => a.id === sig.userEmailAccountId) ?? accounts.find(a => a.id === activeAccountId);
    if (!tryDecodeMetaComment(sig.htmlBody)) {
      hydrateLegacyHtml(sig.htmlBody, linkedAcc);
    }
  }

  onMount(() => {
    untrack(() => {
      errorMsg = '';
      if (signatures.length > 0) {
        const preferred = signatures.find(s => s.isDefault) ?? signatures[0];
        selectSignatureForEdit(preferred);
      } else {
        startNewSignature();
      }
    });
  });

  async function handleLogoUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    uploadingImg = true;
    errorMsg = '';
    try {
      const res = await uploadEmailSignatureImage(file);
      bLogoUrl = res.url;
      generateSignature();
    } catch (err: any) {
      errorMsg = err?.detail || err?.message || 'Failed to upload image.';
    } finally {
      uploadingImg = false;
    }
  }

  async function handleSave(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim()) {
      errorMsg = 'Signature name is required.';
      return;
    }
    if (!htmlBody.trim()) {
      errorMsg = 'Signature content cannot be empty.';
      return;
    }

    saving = true;
    errorMsg = '';
    try {
      const payload = {
        name: name.trim(),
        userEmailAccountId: userEmailAccountId ? Number(userEmailAccountId) : null,
        htmlBody: htmlBody.trim(),
        textBody: textBody.trim() || null,
        isDefault,
        includeOnNew,
        includeOnReply
      };

      const wasNew = editingId == null;
      const saved = editingId
        ? await updateEmailSignature(editingId, payload)
        : await createEmailSignature(payload);

      const refreshed = await getEmailSignatures();
      editingId = saved.id;
      onChanged(refreshed, wasNew ? 'Signature created.' : 'Signature saved.');
    } catch (err: any) {
      errorMsg = err?.detail || err?.message || 'Failed to save signature.';
    } finally {
      saving = false;
    }
  }

  async function handleSetDefault(sig: EmailSignature, e: Event) {
    e.stopPropagation();
    errorMsg = '';
    try {
      const refreshed = await setDefaultEmailSignature(sig.id);
      if (editingId === sig.id) isDefault = true;
      onChanged(refreshed, `"${sig.name}" set as default signature.`);
    } catch (err: any) {
      errorMsg = err?.detail || err?.message || 'Failed to update default signature.';
    }
  }

  async function handleDelete(sig: EmailSignature, e: Event) {
    e.stopPropagation();
    if (!confirm(`Delete signature "${sig.name}"?`)) return;
    deletingId = sig.id;
    errorMsg = '';
    try {
      await deleteEmailSignature(sig.id);
      const refreshed = await getEmailSignatures();
      onChanged(refreshed, `Deleted signature "${sig.name}".`);
      if (editingId === sig.id) {
        if (refreshed.length > 0) {
          selectSignatureForEdit(refreshed[0]);
        } else {
          startNewSignature();
        }
      }
    } catch (err: any) {
      errorMsg = err?.detail || err?.message || 'Failed to delete signature.';
    } finally {
      deletingId = null;
    }
  }

  let previewDoc = $derived.by(() => {
    const body = resolveSignatureAssetUrls(htmlBody || '');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:10px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;}img{max-width:100%;height:auto;}</style></head><body>${body || '<span style="color:#94a3b8;font-size:12px;">Signature preview will appear here...</span>'}</body></html>`;
  });
</script>

<div
  class="fixed inset-0 z-[60] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === 'Escape' && onClose()}
  role="dialog"
  aria-modal="true"
  tabindex="-1"
>
  <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col max-h-[94vh]">
    <div class="px-5 py-3.5 border-b border-border flex items-center justify-between bg-muted/20 shrink-0">
      <div>
        <h3 class="font-bold text-sm text-foreground flex items-center gap-2">
          <PenSquare class="h-4 w-4 text-primary" />
          <span>Email Signatures</span>
        </h3>
        <p class="text-[11px] text-muted-foreground mt-0.5">
          Customize your corporate Texas Travel &amp; Tourism email signature for new emails, replies, or specific mailboxes.
        </p>
      </div>
      <button type="button" onclick={onClose} class="text-muted-foreground hover:text-foreground cursor-pointer p-1" aria-label="Close signatures modal">
        <X class="h-4 w-4" />
      </button>
    </div>

    {#if !dev}
      <div class="p-8 sm:p-12 text-center space-y-5">
        <div class="flex justify-center">
          <div class="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Construction class="h-7 w-7" />
          </div>
        </div>
        <div class="space-y-2">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold uppercase tracking-wider">
            <Clock class="h-3 w-3" />
            <span>Coming Soon</span>
          </div>
          <h4 class="text-xl font-bold tracking-tight text-foreground">
            Email Signatures — Under Development
          </h4>
          <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
            Corporate email signature customization is currently under active development and will be available in production soon.
          </p>
        </div>
        <div>
          <Button type="button" variant="outline" size="sm" onclick={onClose} class="rounded-xl text-xs px-5 cursor-pointer">
            Close
          </Button>
        </div>
      </div>
    {:else}
    <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[220px_1fr] overflow-hidden">
      <!-- Saved Signatures Sidebar -->
      <div class="border-b md:border-b-0 md:border-r border-border bg-muted/15 p-3 flex flex-col gap-2.5 overflow-y-auto max-h-52 md:max-h-none">
        <Button type="button" size="sm" variant="outline" onclick={startNewSignature} class="w-full gap-1.5 text-xs justify-center cursor-pointer">
          <Plus class="h-3.5 w-3.5" />
          <span>New Signature</span>
        </Button>

        {#if signatures.length === 0}
          <div class="text-[11px] text-muted-foreground text-center py-6 px-2">
            No saved signatures yet. Customize your details on the right and click Save Signature.
          </div>
        {:else}
          <div class="space-y-1.5">
            {#each signatures as sig (sig.id)}
              <div
                role="button"
                tabindex="0"
                onclick={() => selectSignatureForEdit(sig)}
                onkeydown={(e) => e.key === 'Enter' && selectSignatureForEdit(sig)}
                class="p-2.5 rounded-lg border text-left cursor-pointer transition-colors {editingId === sig.id ? 'bg-primary/10 border-primary/40' : 'bg-background border-border hover:bg-muted/40'}"
              >
                <div class="flex items-start justify-between gap-1.5">
                  <span class="text-xs font-semibold text-foreground truncate">{sig.name}</span>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onclick={(e) => handleSetDefault(sig, e)}
                      title={sig.isDefault ? 'Default signature' : 'Set as default'}
                      class="p-0.5 rounded hover:text-amber-500 cursor-pointer {sig.isDefault ? 'text-amber-500' : 'text-muted-foreground/50'}"
                    >
                      <Star class="h-3.5 w-3.5 {sig.isDefault ? 'fill-amber-400' : ''}" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === sig.id}
                      onclick={(e) => handleDelete(sig, e)}
                      title="Delete signature"
                      class="p-0.5 rounded text-muted-foreground/60 hover:text-destructive cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-1">
                  {#if sig.isDefault}
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Default
                    </span>
                  {/if}
                  <span class="text-[10px] text-muted-foreground truncate">
                    {sig.accountEmailAddress || 'All mailboxes'}
                  </span>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Builder & Live Preview -->
      <form onsubmit={handleSave} class="flex-1 overflow-y-auto p-5 space-y-4">
        {#if errorMsg}
          <Alert.Root variant="destructive" class="py-2">
            <AlertCircle class="h-4 w-4" />
            <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
          </Alert.Root>
        {/if}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="sigName" class="text-xs font-semibold text-muted-foreground block mb-1">Signature Name *</label>
            <Input id="sigName" bind:value={name} placeholder="e.g. Default Work Signature" class="h-8 text-xs" required />
          </div>

          <div>
            <label for="sigMailbox" class="text-xs font-semibold text-muted-foreground block mb-1">Apply to Mailbox</label>
            <select
              id="sigMailbox"
              bind:value={userEmailAccountId}
              class="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">All connected mailboxes</option>
              {#each accounts as acc (acc.id)}
                <option value={String(acc.id)}>{acc.emailAddress} ({acc.provider})</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-4 text-xs">
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" bind:checked={includeOnNew} class="rounded border-border" />
            <span>Auto-add on new emails</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" bind:checked={includeOnReply} class="rounded border-border" />
            <span>Auto-add on replies &amp; forwards</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" bind:checked={isDefault} class="rounded border-border" />
            <span>Set as default</span>
          </label>
        </div>

        <!-- Corporate Signature Builder -->
        <div class="border border-border rounded-lg overflow-hidden">
          <div class="px-3.5 py-2 bg-muted/30 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <PenSquare class="h-3.5 w-3.5 text-primary" />
              <span>Signature Details</span>
            </div>

            <div class="flex items-center gap-2">
              <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-[11px] font-medium cursor-pointer">
                {#if uploadingImg}
                  <Loader2 class="h-3 w-3 animate-spin" />
                  <span>Uploading...</span>
                {:else}
                  <Upload class="h-3 w-3" />
                  <span>Upload Custom Logo</span>
                {/if}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.jfif,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                  onchange={handleLogoUpload}
                  disabled={uploadingImg}
                  class="hidden"
                />
              </label>
              {#if bLogoUrl !== DEFAULT_TEXAS_BADGE}
                <button
                  type="button"
                  onclick={() => { bLogoUrl = DEFAULT_TEXAS_BADGE; generateSignature(); }}
                  class="inline-flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
                >
                  <RotateCcw class="h-3 w-3" />
                  <span>Reset to Texas Badge</span>
                </button>
              {/if}
            </div>
          </div>

          <div class="p-3.5 space-y-3 bg-card">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label for="bFullName" class="text-[11px] text-muted-foreground block mb-1">Full Name (Uppercase)</label>
                <Input id="bFullName" bind:value={bFullName} oninput={generateSignature} placeholder="SHARAFUDHEEN THAYYIL" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bJobTitle" class="text-[11px] text-muted-foreground block mb-1">Job Title</label>
                <Input id="bJobTitle" bind:value={bJobTitle} oninput={generateSignature} placeholder="Managing Director" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bPhone1" class="text-[11px] text-muted-foreground block mb-1">Phone 1</label>
                <Input id="bPhone1" bind:value={bPhone1} oninput={generateSignature} placeholder="+973 77990010" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bPhone2" class="text-[11px] text-muted-foreground block mb-1">Phone 2</label>
                <Input id="bPhone2" bind:value={bPhone2} oninput={generateSignature} placeholder="+973 346 01060" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bEmail1" class="text-[11px] text-muted-foreground block mb-1">Primary Email</label>
                <Input id="bEmail1" bind:value={bEmail1} oninput={generateSignature} placeholder="md@texastravelsbh.com" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bEmail2" class="text-[11px] text-muted-foreground block mb-1">Secondary Email</label>
                <Input id="bEmail2" bind:value={bEmail2} oninput={generateSignature} placeholder="info@texastravelsbh.com" class="h-8 text-xs" />
              </div>
              <div>
                <label for="bWebsite" class="text-[11px] text-muted-foreground block mb-1">Website</label>
                <Input id="bWebsite" bind:value={bWebsite} oninput={generateSignature} placeholder="www.texastravelsbh.com" class="h-8 text-xs" />
              </div>
              <div>
                <span class="text-[11px] text-muted-foreground block mb-1">Accent Wing Color</span>
                <div class="flex items-center gap-1.5 h-8">
                  {#each ACCENT_PRESETS as c}
                    <button
                      type="button"
                      onclick={() => { bAccentColor = c; generateSignature(); }}
                      aria-label={`Color ${c}`}
                      class="h-6 w-6 rounded-full border-2 cursor-pointer transition-transform {bAccentColor === c ? 'border-foreground scale-110' : 'border-transparent'}"
                      style="background-color: {c}"
                    ></button>
                  {/each}
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label for="bAddress" class="text-[11px] text-muted-foreground block mb-1">Head Office Address</label>
                <textarea
                  id="bAddress"
                  bind:value={bAddress}
                  oninput={generateSignature}
                  rows={3}
                  class="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                ></textarea>
              </div>
              <div>
                <label for="bBranch1" class="text-[11px] text-muted-foreground block mb-1">Branch 1</label>
                <textarea
                  id="bBranch1"
                  bind:value={bBranch1}
                  oninput={generateSignature}
                  disabled={!bShowBranches}
                  rows={3}
                  class="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                ></textarea>
              </div>
              <div>
                <label for="bBranch2" class="text-[11px] text-muted-foreground block mb-1">Branch 2</label>
                <textarea
                  id="bBranch2"
                  bind:value={bBranch2}
                  oninput={generateSignature}
                  disabled={!bShowBranches}
                  rows={3}
                  class="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                ></textarea>
              </div>
            </div>

            <div>
              <label for="bServices" class="text-[11px] text-muted-foreground block mb-1">Services Strip (separated by `|`)</label>
              <Input id="bServices" bind:value={bServices} oninput={generateSignature} class="h-8 text-xs" />
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              <div class="flex flex-wrap items-center gap-4">
                <label class="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={bShowBranches} onchange={generateSignature} class="rounded border-border" />
                  <span>Show Branches</span>
                </label>
                <label class="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={bShowSocials} onchange={generateSignature} class="rounded border-border" />
                  <span>Show Social Icons</span>
                </label>
                <label class="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={bShowBadges} onchange={generateSignature} class="rounded border-border" />
                  <span>Show Accreditation Badges</span>
                </label>
              </div>

              {#if bShowSocials}
                <button
                  type="button"
                  onclick={() => showSocialLinksConfig = !showSocialLinksConfig}
                  class="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  {showSocialLinksConfig ? 'Hide Social URLs' : 'Edit Social URLs'}
                </button>
              {/if}
            </div>

            {#if bShowSocials && showSocialLinksConfig}
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 border-t border-border/60">
                <div>
                  <label for="bFacebookUrl" class="text-[10px] text-muted-foreground block mb-0.5">Facebook URL</label>
                  <Input id="bFacebookUrl" bind:value={bFacebookUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
                <div>
                  <label for="bInstagramUrl" class="text-[10px] text-muted-foreground block mb-0.5">Instagram URL</label>
                  <Input id="bInstagramUrl" bind:value={bInstagramUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
                <div>
                  <label for="bLinkedinUrl" class="text-[10px] text-muted-foreground block mb-0.5">LinkedIn URL</label>
                  <Input id="bLinkedinUrl" bind:value={bLinkedinUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
                <div>
                  <label for="bXUrl" class="text-[10px] text-muted-foreground block mb-0.5">X (Twitter) URL</label>
                  <Input id="bXUrl" bind:value={bXUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
                <div>
                  <label for="bTiktokUrl" class="text-[10px] text-muted-foreground block mb-0.5">TikTok URL</label>
                  <Input id="bTiktokUrl" bind:value={bTiktokUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
                <div>
                  <label for="bSocialWebUrl" class="text-[10px] text-muted-foreground block mb-0.5">Globe / Website URL</label>
                  <Input id="bSocialWebUrl" bind:value={bSocialWebUrl} oninput={generateSignature} class="h-7 text-[11px]" />
                </div>
              </div>
            {/if}
          </div>
        </div>

        <!-- Live Preview -->
        <div class="space-y-1.5">
          <div class="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <Eye class="h-3.5 w-3.5" />
            <span>Live Preview</span>
          </div>
          <div class="border border-border rounded-lg overflow-x-auto bg-white">
            <iframe
              title="Signature live preview"
              sandbox=""
              srcdoc={previewDoc}
              class="w-full min-w-[820px] h-60 border-0 block"
            ></iframe>
          </div>
        </div>

        <div class="pt-2 border-t border-border flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onclick={onClose} class="text-xs">Close</Button>
          <Button type="submit" size="sm" disabled={saving} class="text-xs gap-1.5">
            {#if saving}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              <span>Saving...</span>
            {:else}
              <Check class="h-3.5 w-3.5" />
              <span>{editingId ? 'Save Changes' : 'Save Signature'}</span>
            {/if}
          </Button>
        </div>
      </form>
    </div>
    {/if}
  </div>
</div>
