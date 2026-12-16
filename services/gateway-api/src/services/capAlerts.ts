import crypto from 'node:crypto';
import type { CapAlertRecord } from '../types.js';

export interface CreateCapAlertInput {
  sender: string;
  status: CapAlertRecord['status'];
  msgType: CapAlertRecord['msgType'];
  scope: CapAlertRecord['scope'];
  isOfficial: boolean;
  sourceType: CapAlertRecord['sourceType'];
  category: CapAlertRecord['category'];
  event: string;
  urgency: CapAlertRecord['urgency'];
  severity: CapAlertRecord['severity'];
  certainty: CapAlertRecord['certainty'];
  headline: string;
  description: string;
  instruction?: string;
  areaDesc: string;
  polygon?: [number, number][];
  expiresInMinutes: number;
  issuedByUserId: string;
  verifiedBy?: string;
}

export function computeAlertDedupHash(input: Pick<CreateCapAlertInput, 'event' | 'areaDesc' | 'severity' | 'headline' | 'sourceType'>): string {
  const canonical = [
    input.sourceType,
    input.event.trim().toLowerCase(),
    input.areaDesc.trim().toLowerCase(),
    input.severity.toLowerCase(),
    input.headline.trim().toLowerCase(),
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function buildCapAlertRecord(input: CreateCapAlertInput): CapAlertRecord {
  const now = new Date();
  const expires = new Date(now.getTime() + input.expiresInMinutes * 60_000);
  const identifier = `urn:oid:2.49.0.0.356.0.${now.getTime()}.${crypto.randomBytes(3).toString('hex')}`;

  return {
    identifier,
    sender: input.sender,
    sent: now.toISOString(),
    status: input.status,
    msgType: input.msgType,
    scope: input.scope,
    isOfficial: input.isOfficial,
    sourceType: input.sourceType,
    category: input.category,
    event: input.event,
    urgency: input.urgency,
    severity: input.severity,
    certainty: input.certainty,
    headline: input.headline,
    description: input.description,
    instruction: input.instruction,
    areaDesc: input.areaDesc,
    polygon: input.polygon,
    dedupHash: computeAlertDedupHash(input),
    expires: expires.toISOString(),
    issuedByUserId: input.issuedByUserId,
    verifiedBy: input.verifiedBy,
    acknowledgedBy: [],
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates OASIS Common Alerting Protocol (CAP) 1.2 compliant XML.
 * Reference: OASIS CAP v1.2 Standard (urn:oasis:names:tc:emergency:cap:1.2)
 */
export function renderCap12Xml(alert: CapAlertRecord): string {
  const polygonTag = alert.polygon && alert.polygon.length >= 3
    ? `<polygon>${alert.polygon.map(([lat, lng]) => `${lat},${lng}`).join(' ')}</polygon>`
    : '';
  const instructionTag = alert.instruction
    ? `<instruction>${escapeXml(alert.instruction)}</instruction>`
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">',
    `  <identifier>${escapeXml(alert.identifier)}</identifier>`,
    `  <sender>${escapeXml(alert.sender)}</sender>`,
    `  <sent>${escapeXml(alert.sent)}</sent>`,
    `  <status>${escapeXml(alert.status)}</status>`,
    `  <msgType>${escapeXml(alert.msgType)}</msgType>`,
    `  <scope>${escapeXml(alert.scope)}</scope>`,
    `  <note>BRG_SOURCE_TYPE=${escapeXml(alert.sourceType)};OFFICIAL=${alert.isOfficial}</note>`,
    '  <info>',
    `    <category>${escapeXml(alert.category)}</category>`,
    `    <event>${escapeXml(alert.event)}</event>`,
    `    <urgency>${escapeXml(alert.urgency)}</urgency>`,
    `    <severity>${escapeXml(alert.severity)}</severity>`,
    `    <certainty>${escapeXml(alert.certainty)}</certainty>`,
    `    <expires>${escapeXml(alert.expires)}</expires>`,
    `    <headline>${escapeXml(alert.headline)}</headline>`,
    `    <description>${escapeXml(alert.description)}</description>`,
    instructionTag ? `    ${instructionTag}` : '',
    '    <area>',
    `      <areaDesc>${escapeXml(alert.areaDesc)}</areaDesc>`,
    polygonTag ? `      ${polygonTag}` : '',
    '    </area>',
    '  </info>',
    '</alert>',
  ]
    .filter(Boolean)
    .join('\n');
}

