"use client";

import { useState } from "react";
import { ConfirmDialog, IconTile, ListGroup, ListItem, Section, TopAppBar } from "@/components/m3";
import type { IconName } from "@/components/m3";
import { lockApp } from "@/components/app/passcode-guard";
import { useSettings } from "@/lib/data/queries";

const GROUPS: { title: string; items: { title: string; sub: string; icon: IconName; tone: "primary" | "secondary" | "tertiary" | "warning" | "neutral"; href: string }[] }[] = [
    {
        title: "Business",
        items: [
            { title: "Company profile", sub: "Name, GST, logo, seal, terms", icon: "domain", tone: "primary", href: "/settings/company" },
            { title: "Bank & UPI", sub: "Payment details printed on invoices", icon: "account_balance", tone: "tertiary", href: "/settings/bank" },
        ],
    },
    {
        title: "Invoicing",
        items: [
            { title: "Invoice design", sub: "Template and colour of your PDF invoices", icon: "description", tone: "primary", href: "/settings/design" },
            { title: "Invoice numbering", sub: "Prefix, financial year, next number", icon: "numbers", tone: "secondary", href: "/settings/numbering" },
            { title: "Services", sub: "Your catalogue with default rates", icon: "inventory_2", tone: "warning", href: "/settings/services" },
            { title: "Retainers", sub: "Recurring monthly invoices", icon: "autorenew", tone: "tertiary", href: "/retainers" },
        ],
    },
    {
        title: "Reports",
        items: [{ title: "Reports & GST", sub: "GSTR-1, sales, receivables, expenses", icon: "bar_chart", tone: "primary", href: "/settings/reports" }],
    },
];

export function SettingsScreen() {
    const { data: settings } = useSettings();
    const [lockOpen, setLockOpen] = useState(false);

    return (
        <div className="animate-page">
            <TopAppBar title="Settings" variant="large" subtitle={settings?.company_name || "Your company"} />
            <div className="space-y-6 pt-2">
                {GROUPS.map((g) => (
                    <Section key={g.title} title={g.title}>
                        <ListGroup>
                            {g.items.map((it) => (
                                <ListItem key={it.href} href={it.href} leading={<IconTile icon={it.icon} tone={it.tone} />} headline={it.title} supporting={it.sub} chevron />
                            ))}
                        </ListGroup>
                    </Section>
                ))}
                <Section title="Security">
                    <ListGroup>
                        <ListItem onClick={() => setLockOpen(true)} leading={<IconTile icon="lock" tone="neutral" />} headline="Lock app" supporting="Ask for the passcode again" />
                    </ListGroup>
                </Section>
                <p className="pb-4 text-center type-body-s text-on-surface-variant">T-Invoice · open-source GST invoicing</p>
            </div>
            <ConfirmDialog
                open={lockOpen}
                onClose={() => setLockOpen(false)}
                onConfirm={() => { setLockOpen(false); void lockApp(); }}
                icon="lock"
                title="Lock the app?"
                message="You'll need the passcode to open it again."
                confirmLabel="Lock"
            />
        </div>
    );
}
