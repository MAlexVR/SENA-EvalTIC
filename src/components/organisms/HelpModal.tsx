import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HelpCircle } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

interface HelpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HelpModal({ open, onOpenChange }: HelpModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="fixed inset-0 top-0 left-0 translate-x-0 translate-y-0 w-full h-[100dvh] max-w-none border-none rounded-none sm:bottom-auto sm:top-[50%] sm:left-[50%] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-lg sm:h-auto sm:max-h-[85vh] sm:border-solid sm:border sm:rounded-lg flex flex-col p-0 gap-0 overflow-hidden z-50"
        onInteractOutside={(e) => e.preventDefault()}
        aria-describedby="help-modal-description"
      >
        <DialogHeader className="px-5 py-4 border-b bg-muted/20 flex-none m-0">
          <DialogTitle className="flex items-center gap-2 text-xl text-sena-blue">
            <HelpCircle className="w-6 h-6 text-sena-green-dark" />
            Cómo presentar tu evaluación
          </DialogTitle>
          <DialogDescription
            id="help-modal-description"
            className="text-sena-gray-dark/80 mt-1"
          >
            Plataforma de evaluación de conocimientos en línea
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 md:p-5 flex flex-col gap-4 text-sm text-sena-gray-dark">
          {[
            {
              step: 1,
              title: "Consulta tu evaluación",
              desc: "Elige tu ficha, escribe tu número de documento y el código de la sesión que te da tu instructor, y revisa tus datos. Si tienes varias evaluaciones disponibles, elige la que vas a presentar. Cada una define su tiempo y sus intentos, y los ves antes de iniciar.",
            },
            {
              step: 2,
              title: "El tiempo",
              desc: "Empieza a correr al iniciar y no se detiene, aunque salgas de la pantalla. Si se acaba, se envía lo que hayas respondido. Si se cierra la página y vuelves a entrar a tiempo, retomas el mismo intento, sin las respuestas que habías marcado.",
            },
            {
              step: 3,
              title: "Cómo se responde",
              desc: "Las preguntas salen al azar y pueden pedir marcar, emparejar, ordenar, clasificar, completar, escribir un número o hacer clic en una imagen. Cada pantalla dice qué hacer.",
            },
            {
              step: 4,
              title: "Avanzar entre preguntas",
              desc: "El panel numerado muestra cuáles has respondido. Cuando pasas a otra pregunta, no puedes volver a las que ya respondiste.",
            },
            {
              step: 5,
              title: "Salidas de la evaluación",
              desc: `Cambiar de pestaña o de aplicación, salir de pantalla completa o presionar Impr Pant cuenta como incidencia.${
                APP_CONFIG.useDatabaseBackend ? " Al llegar al límite de salidas, la evaluación se envía automáticamente y queda anulada con nota 0." : ""
              }`,
            },
            {
              step: 6,
              title: "Resultados",
              desc: "Al enviar ves tu nota y puedes descargar el informe en PDF, que se abre con tu número de documento. Las respuestas correctas y la retroalimentación aparecen cuando la evaluación se cierre para todas las fichas que la tienen asignada y nadie la esté presentando, no solo para la tuya: descarga entonces el informe de nuevo desde la portada, con tu ficha, documento y el código actual de la sesión (pídeselo a tu instructor: los anteriores no sirven). Con varios resultados de aprendizaje necesitas mínimo 60% en cada uno. No se te envía ningún correo.",
            },
          ].map((item) => (
            <div key={item.step} className="flex gap-3">
              <div className="shrink-0 w-7 h-7 rounded-sm bg-sena-green-dark text-white text-xs font-bold flex items-center justify-center mt-0.5">
                {item.step}
              </div>
              <div>
                <h3 className="font-semibold text-sena-blue mb-0.5">
                  {item.title}
                </h3>
                <p className="leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex-none p-4 border-t bg-muted/20 md:hidden">
          <button
            onClick={() => onOpenChange(false)}
            className="w-full h-10 rounded-md border border-sena-gray-dark/20 text-sena-blue font-medium text-sm flex items-center justify-center"
          >
            Cerrar Guía
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
