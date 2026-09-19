import { sandboxDocument } from '../../lib/custom-sandbox';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  deleteCustomSpaceMemberRecord,
  upsertCustomSpaceMemberRecord,
} from '../../adapters/customSpaces';
import { memberById } from '../../data/members';
import type {
  CustomSpaceInstall,
  CustomSpaceManifestV2,
  CustomSpaceRecord,
  Member,
  Space,
} from '../../types/domain';

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function publicMember(member: Member) {
  return {
    id: member.id,
    handle: member.handle,
    displayName: member.displayName,
    avatarUrl: member.avatarUrl ?? null,
    initials: member.initials,
  };
}

function publicRecord(record: CustomSpaceRecord) {
  const actor = record.createdBy ? memberById(record.createdBy) : null;
  return {
    id: record.id,
    recordType: record.recordType,
    externalKey: record.externalKey ?? null,
    data: record.data,
    createdBy: record.createdBy ?? null,
    actor: actor ? publicMember(actor) : null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

type HostMessage =
  | { source: 'saibi.host'; bridgeVersion: 1; type: 'space.sync'; payload: unknown }
  | {
      source: 'saibi.host';
      bridgeVersion: 1;
      type: 'response';
      requestId: string;
      ok: boolean;
      data?: unknown;
      error?: string;
    };

export function CustomSpaceApp({
  space,
  install,
  manifest,
  records,
  viewer,
  onRecordUpserted,
  onRecordDeleted,
  onToast,
  configuration={},
  previewOnly=false,
}: {
  configuration?:Record<string,string>;
  previewOnly?:boolean;
  space: Space;
  install: CustomSpaceInstall;
  manifest: CustomSpaceManifestV2;
  records: CustomSpaceRecord[];
  viewer: Member;
  onRecordUpserted: (record: CustomSpaceRecord) => void;
  onRecordDeleted: (key: string) => void;
  onToast: (title: string, tone: 'info' | 'success' | 'warning') => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const app = manifest.app;
  const source = useMemo(() => sandboxDocument(app.document), [app.document]);

  const post = useCallback((message: HostMessage) => {
    frameRef.current?.contentWindow?.postMessage(message, '*');
  }, []);

  const sync = useCallback(() => {
    const root = getComputedStyle(document.documentElement);
    const theme = Object.fromEntries(
      [
        '--surface-base',
        '--surface-content',
        '--surface-raised',
        '--surface-hover',
        '--text-primary',
        '--text-secondary',
        '--text-muted',
        '--border-subtle',
        '--border-strong',
        '--accent',
        '--accent-soft',
        '--accent-text',
        '--danger',
        '--success',
        '--font-sans',
        '--font-mono',
      ].map((token) => [token, root.getPropertyValue(token).trim()]),
    );
    post({
      source: 'saibi.host',
      bridgeVersion: 1,
      type: 'space.sync',
      payload: {
        space: { id: space.id, serverId: space.serverId, name: space.name, topic: space.topic },
        install: { status: install.status, publishedVersion: install.publishedVersion },
        permissions: app.permissions,
        configuration,
        viewer: app.permissions.includes('viewer.read') ? publicMember(viewer) : null,
        records: app.permissions.includes('records.read') ? records.map(publicRecord) : [],
        theme,
      },
    });
  }, [app.permissions, install.publishedVersion, install.status, post, records, space, viewer, configuration]);

  useEffect(() => {
    sync();
  }, [sync]);

  useEffect(() => {
    const respond = (
      requestId: string,
      result: { ok: true; data?: unknown } | { ok: false; error: string },
    ) => post({
      source: 'saibi.host',
      bridgeVersion: 1,
      type: 'response',
      requestId,
      ...result,
    });

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || !isObject(event.data)) return;
      if (event.data.source !== 'saibi.custom-space' || typeof event.data.type !== 'string') return;

      if (event.data.type === 'ready') {
        sync();
        return;
      }

      if (event.data.type === 'toast.show') {
        if (!app.permissions.includes('toast.show') || !isObject(event.data.payload)) return;
        const title = String(event.data.payload.title ?? '').trim().slice(0, 140);
        const requestedTone = event.data.payload.tone;
        const tone = requestedTone === 'success' || requestedTone === 'warning'
          ? requestedTone
          : 'info';
        if (title) onToast(title, tone);
        return;
      }

      const requestId = typeof event.data.requestId === 'string'
        ? event.data.requestId.slice(0, 120)
        : '';
      if (!requestId) return;

      if (!app.permissions.includes('records.write.own')) {
        respond(requestId, { ok: false, error: 'This app does not have member-write permission.' });
        return;
      }
      if (!isObject(event.data.payload)) {
        respond(requestId, { ok: false, error: 'The request payload is invalid.' });
        return;
      }

      if (event.data.type === 'records.upsert') {
        const recordType = String(event.data.payload.recordType ?? '').trim();
        const key = String(event.data.payload.key ?? '').trim();
        const data = event.data.payload.data;
        const allowedType = manifest.recordTypes.some((type) => type.name === recordType);
        if (!allowedType || !key || key.length > 100 || !isObject(data)) {
          respond(requestId, { ok: false, error: 'The record type, key, or data is invalid.' });
          return;
        }
        if (JSON.stringify(data).length > 100_000) {
          respond(requestId, { ok: false, error: 'Record data exceeds 100 KB.' });
          return;
        }
        const write=previewOnly ? Promise.resolve({id:`preview-${key}`,spaceId:space.id,recordType,externalKey:`member:${viewer.id}:${key}`,data,createdBy:viewer.id,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}) : upsertCustomSpaceMemberRecord({ spaceId: space.id, recordType, key, data });
        void write
          .then((record) => {
            onRecordUpserted(record);
            respond(requestId, { ok: true, data: publicRecord(record) });
          })
          .catch((cause: unknown) => {
            respond(requestId, {
              ok: false,
              error: cause instanceof Error ? cause.message : 'The record could not be saved.',
            });
          });
        return;
      }

      if (event.data.type === 'records.delete') {
        const key = String(event.data.payload.key ?? '').trim();
        if (!key || key.length > 100) {
          respond(requestId, { ok: false, error: 'The record key is invalid.' });
          return;
        }
        void (previewOnly ? Promise.resolve() : deleteCustomSpaceMemberRecord(space.id, key))
          .then(() => {
            onRecordDeleted(key);
            respond(requestId, { ok: true });
          })
          .catch((cause: unknown) => {
            respond(requestId, {
              ok: false,
              error: cause instanceof Error ? cause.message : 'The record could not be deleted.',
            });
          });
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [app.permissions, manifest.recordTypes, onRecordDeleted, onRecordUpserted, onToast, post, space.id, sync, previewOnly, viewer.id]);

  return (
    <iframe
      ref={frameRef}
      className="customspace__app"
      title={`${space.name} custom app`}
      sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      key={source}
      src="/custom-sandbox.html"
      onLoad={(event) => {
        const frame = event.currentTarget;
        if (frame.dataset.initialized) { sync(); return; }
        frame.dataset.initialized = 'true';
        frame.contentWindow?.postMessage({ source: 'saibi.host', type: 'document.bootstrap', document: source }, '*');
      }}
    />
  );
}
