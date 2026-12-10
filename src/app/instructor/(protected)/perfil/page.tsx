"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/molecules/PageHeader";
import { SettingsSection } from "@/components/molecules/SettingsSection";
import { MB, type Destino } from "@/lib/almacenamiento";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

interface PerfilData {
  nombre: string;
  email: string;
  emailNotificaciones: boolean;
  resendApiKey: string | null;
  tieneApiKey: boolean;
  cloudinaryCloudName: string | null;
  cloudinaryApiKey: string | null;
  tieneCloudinary: boolean;
  almacenamiento?: {
    destino: Destino | null;
    local: boolean;
    usadoBytes: number;
    cuotaMB: number;
  };
}

export default function PerfilPage() {
  const [perfil, setPerfil] = useState<PerfilData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");

  // What the server says about a refused save
  const [errorGuardar, setErrorGuardar] = useState("");
  const [emailNotificaciones, setEmailNotificaciones] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);

  // Cloudinary state
  const [cloudinaryCloudName, setCloudinaryCloudName] = useState("");
  const [cloudinaryApiKey, setCloudinaryApiKey] = useState("");
  const [cloudinaryApiSecret, setCloudinaryApiSecret] = useState("");
  const [showCloudinarySecret, setShowCloudinarySecret] = useState(false);
  const [cloudinarySaving, setCloudinarySaving] = useState(false);
  const [cloudinarySaveStatus, setCloudinarySaveStatus] = useState<"idle" | "success" | "error">("idle");

  useEffect(() => {
    fetch("/api/instructor/perfil")
      .then((r) => r.json())
      .then((data: PerfilData) => {
        setPerfil(data);
        setEmailNotificaciones(data.emailNotificaciones);
        setApiKey(data.resendApiKey ?? "");
        setCloudinaryCloudName(data.cloudinaryCloudName ?? "");
        setCloudinaryApiKey(data.cloudinaryApiKey ?? "");
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaveStatus("idle");

    const res = await fetch("/api/instructor/perfil", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailNotificaciones, resendApiKey: apiKey }),
    });

    if (res.ok) {
      const updated = await res.json();
      setPerfil((prev) =>
        prev ? { ...prev, ...updated } : prev
      );
      setApiKey(updated.resendApiKey ?? "");
      setSaveStatus("success");
    } else {
      setErrorGuardar((await res.json().catch(() => ({}))).error ?? "");
      setSaveStatus("error");
    }
    setSaving(false);
  };

  const handleCloudinarySave = async () => {
    setCloudinarySaving(true);
    setCloudinarySaveStatus("idle");

    const res = await fetch("/api/instructor/perfil", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cloudinaryCloudName,
        cloudinaryApiKey,
        cloudinaryApiSecret,
      }),
    });

    if (res.ok) {
      const updated = await res.json();
      setPerfil((prev) => (prev ? { ...prev, ...updated } : prev));
      setCloudinaryCloudName(updated.cloudinaryCloudName ?? "");
      setCloudinaryApiKey(updated.cloudinaryApiKey ?? "");
      setCloudinaryApiSecret("");
      setCloudinarySaveStatus("success");
      const actual = await fetch("/api/instructor/perfil").then((r) => r.json()).catch(() => null);
      if (actual) setPerfil(actual);
    } else {
      setErrorGuardar((await res.json().catch(() => ({}))).error ?? "");
      setCloudinarySaveStatus("error");
    }
    setCloudinarySaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <Loader2 className="w-6 h-6 animate-spin text-sena-blue" />
      </div>
    );
  }

  const elegirDestino = async (destinoImagenes: Destino) => {
    const res = await fetch("/api/instructor/perfil", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destinoImagenes }),
    });
    if (!res.ok) {
      setCloudinarySaveStatus("error");
      return;
    }
    setPerfil((prev) =>
      prev?.almacenamiento
        ? { ...prev, almacenamiento: { ...prev.almacenamiento, destino: destinoImagenes } }
        : prev,
    );
  };

  const almacen = perfil?.almacenamiento;
  const usadoMB = (almacen?.usadoBytes ?? 0) / MB;

  const showWarning = emailNotificaciones && !perfil?.tieneApiKey && !apiKey.trim();

  return (
    <div className="space-y-6">
      <PageHeader title="Mi Perfil" description="Tu cuenta, los avisos por correo y las imágenes de tus preguntas." />

      <div>
        <SettingsSection title="Datos de la cuenta" description="Solo el administrador puede cambiarlos.">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-sena-gray-dark/70">Nombre</dt>
              <dd className="mt-0.5 text-sm font-semibold text-sena-blue break-words">{perfil?.nombre}</dd>
            </div>
            <div>
              <dt className="text-xs text-sena-gray-dark/70">Correo institucional</dt>
              <dd className="mt-0.5 text-sm font-semibold text-sena-blue break-all">{perfil?.email}</dd>
            </div>
          </dl>
        </SettingsSection>

        <SettingsSection
          title="Avisos de resultados"
          description={
            <>
              <p>Cuando un aprendiz envía una evaluación tuya, te llega un correo con su nota. A los aprendices no se les envía nada.</p>
              <p className="mt-2">Resend es el servicio que entrega el correo, y la API Key es la clave que le permite a EvalTIC enviarlo con tu cuenta.</p>
            </>
          }
        >
          <div className="max-w-2xl space-y-5">
          {/* Toggle */}
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="email-toggle" className="text-sm font-medium text-sena-blue">
                Recibir avisos por correo
              </Label>
              <p className="text-xs text-sena-gray-dark/70 mt-0.5">
                Necesita la API Key de abajo
              </p>
            </div>
            <Switch
              id="email-toggle"
              checked={emailNotificaciones}
              onCheckedChange={setEmailNotificaciones}
            />
          </div>

          {/* API Key field */}
          <div className="space-y-1.5">
            <Label htmlFor="api-key" className="text-sm font-medium text-sena-blue">
              API Key de Resend
            </Label>
            <div className="relative">
              <Input
                id="api-key"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="re_xxxxxxxxxxxxxxxxxxxx"
                className="pr-10 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Ocultar la clave" : "Mostrar la clave"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sena-gray-dark/70 hover:text-sena-blue transition-colors"
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <p className="text-[11px] text-sena-gray-dark/70">
              Crea una cuenta en{" "}
              <a
                href="https://resend.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sena-blue underline underline-offset-2"
              >
                resend.com
              </a>
              , ve a{" "}
              <span className="font-mono bg-sena-gray-light px-1 rounded">API Keys</span> y genera
              una clave nueva.
            </p>
          </div>

          {/* Warning: toggle on but no key */}
          {showWarning && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Activaste los avisos pero falta la API Key. Los correos{" "}
                <strong>no se enviarán</strong> hasta que configures una clave válida.
              </AlertDescription>
            </Alert>
          )}

          {/* Save status */}
          {saveStatus === "success" && (
            <Alert className="py-2.5 border-sena-green/30 bg-sena-green/5">
              <CheckCircle2 className="h-4 w-4 text-sena-green-dark" />
              <AlertDescription className="text-xs text-sena-green-dark font-medium">
                Configuración guardada correctamente.
              </AlertDescription>
            </Alert>
          )}
          {saveStatus === "error" && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {errorGuardar || "Error al guardar. Inténtalo de nuevo."}
              </AlertDescription>
            </Alert>
          )}

          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? "Guardando..." : "Guardar"}
          </Button>
          </div>
        </SettingsSection>

        <SettingsSection
          title="Imágenes de las preguntas"
          description={
            <p>Se usan en las preguntas de punto activo. Ejemplo: subes el diagrama de una red y el aprendiz debe hacer clic sobre el router.</p>
          }
        >
          <div className="space-y-5">
            {almacen && (
              <div className="space-y-3 text-sm">
                <p>
                  Las imágenes nuevas se guardan en{" "}
                  <strong>
                    {almacen.destino === "cloudinary"
                      ? "tu cuenta de Cloudinary"
                      : almacen.destino === "local"
                        ? "el servidor de EvalTIC"
                        : "ningún sitio todavía: configura Cloudinary abajo"}
                  </strong>
                  . Las que ya están en tus preguntas no se mueven.
                </p>
                {almacen.local && perfil?.tieneCloudinary && (
                  <fieldset className="flex flex-wrap gap-4">
                    <legend className="sr-only">Dónde guardar las imágenes nuevas</legend>
                    {(["cloudinary", "local"] as const).map((d) => (
                      <label key={d} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="destino"
                          checked={almacen.destino === d}
                          onChange={() => elegirDestino(d)}
                          className="accent-sena-green-dark"
                        />
                        {d === "cloudinary" ? "Cloudinary" : "Servidor de EvalTIC"}
                      </label>
                    ))}
                  </fieldset>
                )}
                {almacen.local && (
                  <div className="max-w-md space-y-1">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span>Tu espacio en el servidor</span>
                      <span>{usadoMB.toFixed(1).replace(".", ",")} de {almacen.cuotaMB} MB</span>
                    </div>
                    <Progress
                      value={almacen.cuotaMB ? Math.min(100, (usadoMB / almacen.cuotaMB) * 100) : 100}
                      aria-label="Espacio usado"
                      className="h-2 bg-sena-gray-light [&>div]:bg-sena-green-dark"
                    />
                    <p className="text-xs text-sena-gray-dark/70">
                      Cada imagen se convierte a WebP con un máximo de 1920 píxeles por lado. Para ampliar el espacio, pídelo al administrador.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4 border-t border-sena-gray-dark/10 pt-4">
              <h3 className="text-sm font-semibold text-sena-blue">Tu cuenta de Cloudinary (opcional)</h3>
              <div className="grid gap-4 xl:grid-cols-3">
          {/* Cloud Name */}
          <div className="space-y-1.5">
            <Label htmlFor="cloud-name" className="text-sm font-medium text-sena-blue">
              Cloud Name
            </Label>
            <Input
              id="cloud-name"
              type="text"
              value={cloudinaryCloudName}
              onChange={(e) => setCloudinaryCloudName(e.target.value)}
              placeholder="mi-cloud-name"
              className="font-mono text-sm"
            />
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <Label htmlFor="cloudinary-api-key" className="text-sm font-medium text-sena-blue">
              API Key
            </Label>
            <Input
              id="cloudinary-api-key"
              type="text"
              value={cloudinaryApiKey}
              onChange={(e) => setCloudinaryApiKey(e.target.value)}
              placeholder="123456789012345"
              className="font-mono text-sm"
            />
          </div>

          {/* API Secret (masked) */}
          <div className="space-y-1.5">
            <Label htmlFor="cloudinary-api-secret" className="text-sm font-medium text-sena-blue">
              API Secret
            </Label>
            <div className="relative">
              <Input
                id="cloudinary-api-secret"
                type={showCloudinarySecret ? "text" : "password"}
                value={cloudinaryApiSecret}
                onChange={(e) => setCloudinaryApiSecret(e.target.value)}
                placeholder={perfil?.tieneCloudinary ? "••••••••••••••••" : "Tu API Secret"}
                className="pr-10 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => setShowCloudinarySecret((v) => !v)}
                aria-label={showCloudinarySecret ? "Ocultar el secreto" : "Mostrar el secreto"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sena-gray-dark/70 hover:text-sena-blue transition-colors"
              >
                {showCloudinarySecret ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <p className="text-[11px] text-sena-gray-dark/70">
              Encuentra estas credenciales en{" "}
              <a
                href="https://cloudinary.com/console"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sena-blue underline underline-offset-2"
              >
                cloudinary.com/console
              </a>
              .
            </p>
          </div>

              </div>
          {/* Status badge */}
          <div className="flex items-center gap-2">
            {perfil?.tieneCloudinary ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sena-green-dark">
                <CheckCircle2 size={13} />
                Cloudinary configurado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sena-gray-dark/70">
                <AlertCircle size={13} />
                Sin configurar
              </span>
            )}
          </div>

          {/* Save status */}
          {cloudinarySaveStatus === "success" && (
            <Alert className="py-2.5 border-sena-green/30 bg-sena-green/5">
              <CheckCircle2 className="h-4 w-4 text-sena-green-dark" />
              <AlertDescription className="text-xs text-sena-green-dark font-medium">
                Configuración de Cloudinary guardada correctamente.
              </AlertDescription>
            </Alert>
          )}
          {cloudinarySaveStatus === "error" && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {errorGuardar || "Error al guardar. Inténtalo de nuevo."}
              </AlertDescription>
            </Alert>
          )}

          <Button
            onClick={handleCloudinarySave}
            disabled={cloudinarySaving}
            className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
          >
            {cloudinarySaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {cloudinarySaving ? "Guardando..." : "Guardar"}
          </Button>
            </div>
          </div>
        </SettingsSection>
      </div>
    </div>
  );
}
