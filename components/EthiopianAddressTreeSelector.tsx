'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Landmark,
  Layers,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { LOCATION_NODES, type LocationNode } from '@/lib/location-tree';

export interface EthiopianAddressTreeSelection {
  nodeId: string;
  path: LocationNode[];
  formattedAddress: string;
}

interface EthiopianAddressTreeSelectorProps {
  value?: EthiopianAddressTreeSelection | null;
  onChange: (selection: EthiopianAddressTreeSelection | null) => void;
  disabled?: boolean;
  error?: string;
  placeholder?: string;
}

const COUNTRY_ID = LOCATION_NODES.find(([, name, , type]) => type === 'Country' && name === 'Ethiopia')?.[0] ?? '1';

function nodeId(node: LocationNode): string {
  return node[0];
}

function nodeName(node: LocationNode): string {
  return node[1];
}

function nodeAmName(node: LocationNode): string {
  return node[2];
}

function nodeType(node: LocationNode): string {
  return node[3];
}

function parentId(node: LocationNode): string {
  return node[4];
}

function buildPath(id: string): LocationNode[] {
  const byId = new Map(LOCATION_NODES.map((node) => [nodeId(node), node]));
  const path: LocationNode[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);

  while (current && !seen.has(nodeId(current))) {
    path.unshift(current);
    seen.add(nodeId(current));
    current = byId.get(parentId(current));
  }

  return path;
}

function iconFor(type: string) {
  if (type === 'Region') return <Landmark className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />;
  if (type === 'City Administration') return <Building2 className="h-3.5 w-3.5 shrink-0 text-forest" aria-hidden="true" />;
  if (type === 'Sub-City') return <Building className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />;
  if (type === 'Zone') return <Layers className="h-3.5 w-3.5 shrink-0 text-gold-dark" aria-hidden="true" />;
  return <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />;
}

export function EthiopianAddressTreeSelector({
  value,
  onChange,
  disabled = false,
  error,
  placeholder = 'Select address / አድራሻ ይምረጡ',
}: EthiopianAddressTreeSelectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set([COUNTRY_ID]));

  const childrenByParent = useMemo(() => {
    const result = new Map<string, LocationNode[]>();
    for (const node of LOCATION_NODES) {
      const children = result.get(parentId(node)) ?? [];
      children.push(node);
      result.set(parentId(node), children);
    }
    for (const children of result.values()) {
      children.sort((a, b) => {
        const typeOrder: Record<string, number> = {
          Country: 0,
          'City Administration': 1,
          Region: 2,
          Zone: 3,
          'Sub-City': 4,
          Woreda: 5,
        };
        return (typeOrder[nodeType(a)] ?? 9) - (typeOrder[nodeType(b)] ?? 9) || nodeName(a).localeCompare(nodeName(b));
      });
    }
    return result;
  }, []);

  const roots = useMemo(
    () => LOCATION_NODES.filter((node) => nodeId(node) === COUNTRY_ID),
    [],
  );

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return [];
    return LOCATION_NODES
      .filter((node) =>
        nodeName(node).toLocaleLowerCase().includes(normalized) ||
        nodeAmName(node).toLocaleLowerCase().includes(normalized) ||
        nodeType(node).toLocaleLowerCase().includes(normalized),
      )
      .sort((a, b) => nodeName(a).localeCompare(nodeName(b)))
      .slice(0, 100);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const displayLabel = value?.formattedAddress || '';

  const selectNode = (node: LocationNode) => {
    const path = buildPath(nodeId(node));
    onChange({
      nodeId: nodeId(node),
      path,
      formattedAddress: path.filter((item) => nodeType(item) !== 'Country').map(nodeName).join(', '),
    });
    setOpen(false);
    setQuery('');
  };

  const toggleExpanded = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (node: LocationNode, depth = 0): React.ReactNode => {
    const id = nodeId(node);
    const children = childrenByParent.get(id) ?? [];
    const expanded = expandedIds.has(id);
    const selected = value?.nodeId === id;

    return (
      <div key={id} className="select-none">
        <div
          role="button"
          tabIndex={0}
          onClick={() => selectNode(node)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              selectNode(node);
            }
          }}
          className={`group flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-xs transition-colors ${
            selected ? 'bg-brand text-white' : 'text-ink hover:bg-parchment'
          }`}
          style={{ marginLeft: depth * 14 }}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {children.length > 0 ? (
              <button
                type="button"
                onClick={(event) => toggleExpanded(id, event)}
                className="rounded p-0.5 text-ink-muted hover:text-ink"
                aria-label={expanded ? `Collapse ${nodeName(node)}` : `Expand ${nodeName(node)}`}
              >
                {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
            ) : (
              <span className="h-3 w-3 shrink-0" />
            )}
            {iconFor(nodeType(node))}
            <span className="truncate font-medium">{nodeName(node)}</span>
            {nodeAmName(node) && (
              <span className={`truncate text-[11px] ${selected ? 'text-white/80' : 'text-ink-muted'}`}>
                ({nodeAmName(node)})
              </span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className={`rounded border px-1 py-0.5 text-[9px] uppercase ${selected ? 'border-white/40 text-white/90' : 'border-parchment-rule text-ink-muted'}`}>
              {nodeType(node)}
            </span>
          </span>
        </div>
        {expanded && children.length > 0 && (
          <div className="mt-0.5 space-y-0.5">
            {children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="tree"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          onClick={() => {
            setOpen((previous) => !previous);
            setExpandedIds(new Set([COUNTRY_ID]));
            setQuery('');
          }}
          className={`flex min-h-[46px] min-w-0 flex-1 items-center justify-between gap-2 rounded-md border bg-white px-3 text-left text-sm ${
            error ? 'border-danger' : 'border-parchment-rule'
          } ${disabled ? 'cursor-not-allowed bg-parchment text-ink-muted' : 'hover:border-brand'}`}
        >
          <span className={`flex min-w-0 items-center gap-2 truncate ${displayLabel ? 'text-ink' : 'text-ink-muted/70'}`}>
            <MapPin className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <span className="truncate">{displayLabel || placeholder}</span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>
        {displayLabel && !disabled && (
          <button
            type="button"
            aria-label="Clear address"
            onClick={() => onChange(null)}
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink-muted hover:bg-parchment hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-md border border-parchment-rule bg-white p-2.5 shadow-xl sm:w-[480px]">
          <div className="flex items-center justify-between border-b border-parchment-border px-1 pb-2">
            <span className="text-xs font-semibold text-ink">Ethiopian Address Tree</span>
            <span className="text-[10px] text-ink-muted">Select a division to pick it</span>
          </div>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted/70" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search region, zone, sub-city, woreda..."
              className="h-9 w-full rounded-md border border-parchment-rule bg-white pl-8 pr-3 text-xs text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>
          <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-parchment-border bg-parchment/20 p-1">
            {query.trim() ? (
              searchResults.length > 0 ? (
                searchResults.map((node) => (
                  <div key={nodeId(node)}>
                    {renderNode(node)}
                    <p className="mb-1 ml-8 truncate text-[10px] text-ink-muted">
                      {buildPath(nodeId(node)).filter((item) => nodeType(item) !== 'Country').map(nodeName).join(' › ')}
                    </p>
                  </div>
                ))
              ) : (
                <p className="p-4 text-center text-xs text-ink-muted">No matching address found.</p>
              )
            ) : (
              roots.map((node) => renderNode(node))
            )}
          </div>
          <p className="pt-2 text-center text-[10px] text-ink-muted">Click any region, city, zone, sub-city, or woreda to select.</p>
        </div>
      )}
    </div>
  );
}
