import { Box, RefreshCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ArWorkspaceController } from "./use-ar-workspace";

export function ArModelLibrary({ workspace }: { readonly workspace: ArWorkspaceController }) {
  const { state } = workspace;
  return (
    <Card className="xl:min-h-full xl:rounded-none xl:border-0 xl:shadow-none">
      <CardHeader className="p-4 pb-3">
        <CardTitle>Maquettes du chantier</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 p-4 pt-0">
        <div className="space-y-2">
          <Label className="flex items-center gap-2" htmlFor="ifc-import">
            <Upload aria-hidden="true" className="h-4 w-4" />
            Importer un IFC
          </Label>
          <Input
            accept=".ifc"
            aria-describedby="ifc-import-help"
            disabled={state.busy}
            id="ifc-import"
            type="file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) workspace.upload(file);
              event.target.value = "";
            }}
          />
          <p className="text-xs text-muted-foreground" id="ifc-import-help">
            Format IFC STEP · 100 Mo maximum. Le fichier original est conservé.
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Bibliothèque ({state.models.length})</p>
          <Button
            aria-label="Actualiser la bibliothèque"
            className="h-9 px-2"
            disabled={state.busy}
            onClick={() => {
              workspace.retry();
            }}
            variant="secondary"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
        <nav aria-label="Modèles IFC" className="max-h-96 space-y-2 overflow-auto">
          {state.models.map((model) => (
            <button
              aria-pressed={state.model?.id === model.id}
              className={cn(
                "flex w-full items-start gap-3 rounded-md border p-3 text-left text-sm hover:bg-muted disabled:opacity-60",
                state.model?.id === model.id ? "border-primary bg-primary/10" : "border-border",
              )}
              disabled={state.busy}
              key={model.id}
              onClick={() => {
                workspace.open(model);
              }}
              type="button"
            >
              <Box aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block break-all font-medium">{model.name}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(model.createdAt).toLocaleDateString("fr-FR")}
                </span>
              </span>
            </button>
          ))}
          {!state.busy && !state.models.length ? (
            <p className="text-sm text-muted-foreground">Aucune maquette IFC pour ce chantier.</p>
          ) : null}
        </nav>
      </CardContent>
    </Card>
  );
}
