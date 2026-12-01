import { z } from "zod";
import { cleanId, isValidGSTIN, isValidPAN, normaliseStateCode } from "@/lib/domain/gst";
import type { ClientInput } from "@/lib/data/mutations";
import type { Client } from "@/types";

export const clientSchema = z.object({
    name: z.string().trim().min(1, "Enter the client's name"),
    contact_person: z.string().trim().optional(),
    phone: z.string().trim().optional().refine((v) => !v || /^[+\d][\d\s()-]{6,}$/.test(v), "Enter a valid phone number"),
    email: z.string().trim().optional().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email"),
    website: z.string().trim().optional(),
    gst_number: z.string().optional().refine((v) => !v?.trim() || isValidGSTIN(v), "GSTIN should look like 27ABCDE1234F1Z5"),
    pan_number: z.string().optional().refine((v) => !v?.trim() || isValidPAN(v), "PAN should look like ABCDE1234F"),
    state_code: z.string().optional(),
    address: z.string().optional(),
});

export type ClientForm = z.infer<typeof clientSchema>;

export const emptyClient: ClientForm = { name: "", contact_person: "", phone: "", email: "", website: "", gst_number: "", pan_number: "", state_code: "", address: "" };

export function clientToForm(c: Client): ClientForm {
    return {
        name: c.name,
        contact_person: c.contact_person ?? "",
        phone: c.phone ?? "",
        email: c.email ?? "",
        website: c.website ?? "",
        gst_number: c.gst_number ?? "",
        pan_number: c.pan_number ?? "",
        state_code: c.state_code ?? "",
        address: c.address ?? "",
    };
}

export function formToClient(f: ClientForm): ClientInput {
    const gst = cleanId(f.gst_number);
    return {
        name: f.name,
        contact_person: f.contact_person || null,
        phone: f.phone || null,
        email: f.email || null,
        website: f.website || null,
        gst_number: gst || null,
        pan_number: cleanId(f.pan_number) || (gst ? gst.slice(2, 12) : null),
        state_code: normaliseStateCode(f.state_code) || normaliseStateCode(gst.slice(0, 2)) || null,
        address: f.address || null,
    };
}
