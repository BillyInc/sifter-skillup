/**
 * The web admin navigation tree, shared by the persistent sidebar and the
 * mobile drawer.
 *
 * Structure: one `nav` landmark; each group is a labelled list (the group name
 * is a visible label referenced by aria-labelledby), each row a button inside a
 * list item. The current row is marked as the current page. Home and Explore are
 * one row each. Manage and Intelligence are buttons that open their pages in
 * place, and start open when the current page is one of them.
 *
 * `idPrefix` keeps the label ids unique when the sidebar and the drawer are
 * both in the DOM.
 */
import React, { useState } from "react";
import { Feather } from "@expo/vector-icons";
import { GlyphIcon } from "../../components/icons/GlyphIcon";
import { isOpeningGroup, type AdminNavGroup, type AdminNavItem } from "@/lib/adminNav";

export const OPENING_GROUP_ICON: Record<string, React.ComponentProps<typeof Feather>["name"]> = { manage: "users", intelligence: "bar-chart-2" };

export function AdminWebNav({
  groups,
  activeKey,
  idPrefix,
  onNavigate,
  label = "Administrator navigation",
}: {
  groups: readonly AdminNavGroup[];
  activeKey: string | null;
  idPrefix: string;
  onNavigate: (item: AdminNavItem) => void;
  /** Accessible name of the landmark; the drawer gives its own so two never share one. */
  label?: string;
}) {
  const { isOpen, toggle } = useOpenNavGroups(groups, activeKey);
  return (
    <nav className="web-admin-nav" aria-label={label}>
      {groups.map((group) => {
        const labelId = `${idPrefix}-nav-group-${group.key}`;
        const opens = isOpeningGroup(group);
        const open = !opens || isOpen(group);
        return (
          <div key={group.key} className="web-admin-nav-group">
            {opens ? (
              <button className="web-admin-nav-toggle" aria-expanded={open} onClick={() => toggle(group)}>
                <span aria-hidden="true" className="web-admin-nav-icon"><Feather name={OPENING_GROUP_ICON[group.key] ?? "folder"} size={16} color="currentColor" /></span><span id={labelId}>{group.title}</span><span aria-hidden="true" className="web-admin-nav-chevron"><Feather name={open ? "chevron-up" : "chevron-down"} size={16} color="currentColor" /></span>
              </button>
            ) : null}
            {open ? <ul role="list" {...(opens ? { "aria-labelledby": labelId, className: "is-nested" } : { "aria-label": group.title })}>
              {group.items.map((item) => (
                <li key={item.key}>
                  <button className={item.key === activeKey ? "active" : ""} aria-current={item.key === activeKey ? "page" : undefined} onClick={() => onNavigate(item)}>
                    <span aria-hidden="true" className="web-admin-nav-icon"><GlyphIcon glyph={item.icon} size={16} color="currentColor" /></span><span>{item.label}</span>{item.locked ? <small>Locked</small> : null}
                  </button>
                </li>
              ))}
            </ul> : null}
          </div>
        );
      })}
    </nav>
  );
}

/** Which opening groups show their pages: the one with the current page, and any the person opened. */
export function useOpenNavGroups(groups: readonly AdminNavGroup[], activeKey: string | null) {
  const current = groups.find((group) => group.items.some((item) => item.key === activeKey))?.key;
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  // Going to another group's page opens that group again, even if it was closed by hand.
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    if (current) setChosen((now) => ({ ...now, [current]: true }));
  }
  const isOpen = (group: AdminNavGroup) => chosen[group.key] ?? group.key === current;
  return { isOpen, toggle: (group: AdminNavGroup) => setChosen((now) => ({ ...now, [group.key]: !isOpen(group) })) };
}
