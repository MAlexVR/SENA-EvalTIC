"use client";

import { useEffect, useState } from "react";
import { redirect } from "next/navigation";
import { useSession } from "next-auth/react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/molecules/PageHeader";
import { SettingsSection } from "@/components/molecules/SettingsSection";

type Aviso = { type: "success" | "error"; msg: string } | null;

function Mensaje({ aviso }: { aviso: Aviso }) {
  if (!aviso) return null;
  const bien = aviso.type === "success";
  return (
    <p role="status" className={`flex items-center gap-2 text-sm ${bien ? "text-sena-green-dark" : "text-red-700"}`}>
      {bien ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      {aviso.msg}
    </p>
  );
}

export default function ConfiguracionPage() {
  const { data: session, status } = useSession();
  const [senderEmail, setSenderEmail] = useState("");
  const [cuota, setCuota] = useState("");
  const [local, setLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [avisoCorreo, setAvisoCorreo] = useState<Aviso>(null);
  const [avisoCuota, setAvisoCuota] = useState<Aviso>(null);

  // Redirect non-admins
  useEffect(() => {
    if (status === "authenticated" && !session?.user?.isAdmin) {
      redirect("/instructor/dashboard");
    }
  }, [session, status]);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.isAdmin) return;
    fetch("/api/instructor/admin/config")
      .then((r) => r.json())
      .then((data) => {
        setSenderEmail(data.senderEmail ?? "");
        setCuota(String(data.cuotaImagenesMB ?? ""));
        setLocal(!!data.almacenamientoLocal);
        setLoading(false);
      });
  }, [status, session]);

  const guardar = async (clave: string, cambios: object, avisar: (a: Aviso) => void) => {
    setSaving(clave);
    avisar(null);
    try {
      const res = await fetch("/api/instructor/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cambios),
      });
      if (res.ok) {
        avisar({ type: "success", msg: "Guardado." });
      } else {
        const err = await res.json().catch(() => ({}));
        avisar({ type: "error", msg: err.error ?? "No se pudo guardar." });
      }
    } catch {
      avisar({ type: "error", msg: "Sin conexión. Intenta de nuevo." });
    } finally {
      setSaving(null);
    }
  };

  if (status === "loading" || loading) {
    return <div className="text-sena-gray-dark/70 text-sm p-4">Cargando…</div>;
  }

  const cuotaValida = /^\d+$/.test(cuota.trim()) && Number(cuota) <= 100_000;

  return (
    <div className="space-y-6">
      <PageHeader title="Configuración del sistema" description="Aplica a todos los instructores." />

      <div>
        <SettingsSection
          title="Remitente de los correos"
          description={
            <>
              <p>Es quien aparece enviando los avisos de resultados a los instructores.</p>
              <p className="mt-2">
                Mientras no verifiques un dominio propio en Resend, usa <code>onboarding@resend.dev</code>.
              </p>
            </>
          }
        >
          <div className="max-w-2xl space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="senderEmail">Nombre visible y correo</Label>
              <Input
                id="senderEmail"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="EvalTIC SENA <onboarding@resend.dev>"
                className="font-mono text-sm"
              />
              <p className="text-xs text-sena-gray-dark/70 break-words">
                Así lo verá el instructor: <strong>De:</strong> {senderEmail || "(sin remitente)"}
              </p>
            </div>
            <Mensaje aviso={avisoCorreo} />
            <Button
              onClick={() => guardar("correo", { senderEmail }, setAvisoCorreo)}
              disabled={saving !== null || !senderEmail.trim()}
              className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold"
            >
              {saving === "correo" ? "Guardando…" : "Guardar remitente"}
            </Button>
          </div>
        </SettingsSection>

        <SettingsSection
          title="Espacio para imágenes"
          description={
            <p>
              Cuánto puede ocupar cada instructor en el servidor. Se puede cambiar para uno solo en
              Instructores, al editarlo.
            </p>
          }
        >
          <div className="max-w-2xl space-y-3">
            {!local && (
              <p className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">
                El almacenamiento en el servidor está apagado (falta la variable UPLOAD_DIR). Las
                imágenes van a la cuenta de Cloudinary de cada instructor y este límite no se aplica.
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="cuota">Espacio por instructor</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="cuota"
                  inputMode="numeric"
                  value={cuota}
                  onChange={(e) => setCuota(e.target.value)}
                  className="w-28 text-right tabular-nums"
                  aria-invalid={!cuotaValida}
                />
                <span className="text-sm text-sena-gray-dark/70">MB</span>
              </div>
              <p className="text-xs text-sena-gray-dark/70">
                Ejemplo: con 50 MB caben unos cientos de diagramas. Con 0 no se pueden subir más.
              </p>
            </div>
            <Mensaje aviso={avisoCuota} />
            <Button
              onClick={() => guardar("cuota", { cuotaImagenesMB: Number(cuota) }, setAvisoCuota)}
              disabled={saving !== null || !cuotaValida}
              className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold"
            >
              {saving === "cuota" ? "Guardando…" : "Guardar espacio"}
            </Button>
          </div>
        </SettingsSection>
      </div>
    </div>
  );
}
