/**
 * The web admin navigation tree, shared by the persistent sidebar and the
 * mobile drawer.
 *
 * Structure: one `nav` landmark; each group is a labelled list (the group name
 * is a visible label referenced by aria-labelledby), each row a button inside a
 * list item. The current row is marked as the current page. Groups are always
 * expanded: the shell has no collapse behaviour, so none is added here.
 *
 * `idPrefix` keeps the label ids unique when the sidebar and the drawer are
 * both in the DOM.
 */
import React from "react";
import { GlyphIcon } from "../../components/icons/GlyphIcon";
import type { AdminNavGroup, AdminNavItem } from "@/lib/adminNav";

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
  return (
    <nav className="web-admin-nav" aria-label={label}>
      {groups.map((group) => {
        const labelId = `${idPrefix}-nav-group-${group.key}`;
        return (
          <div key={group.key} className="web-admin-nav-group">
            <p id={labelId}>{group.title}</p>
            <ul role="list" aria-labelledby={labelId}>
              {group.items.map((item) => (
                <li key={item.key}>
                  <button className={item.key === activeKey ? "active" : ""} aria-current={item.key === activeKey ? "page" : undefined} onClick={() => onNavigate(item)}>
                    <span aria-hidden="true" className="web-admin-nav-icon"><GlyphIcon glyph={item.icon} size={16} color="currentColor" /></span><span>{item.label}</span>{item.locked ? <small>Locked</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
