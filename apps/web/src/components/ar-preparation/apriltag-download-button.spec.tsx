import { defaultArCalibration } from "@smartsite/shared";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { downloadAprilTags } from "@/lib/apriltag/download";
import { AprilTagDownloadButton } from "./apriltag-download-button";

vi.mock("@/lib/apriltag/download", () => ({
  downloadAprilTags: vi.fn().mockResolvedValue(undefined),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("affiche le téléchargement uniquement en mode AprilTags et utilise les paramètres actuels", () => {
  const calibration = defaultArCalibration();
  const { rerender } = render(<AprilTagDownloadButton calibration={calibration} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  calibration.mode = "apriltag";
  rerender(<AprilTagDownloadButton calibration={calibration} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Télécharger les AprilTags A, B et C (PDF)" }),
  );
  expect(downloadAprilTags).toHaveBeenCalledWith(calibration);
});

it("désactive le téléchargement lorsque les paramètres sont invalides", () => {
  const calibration = defaultArCalibration();
  calibration.mode = "apriltag";
  calibration.aprilTags.ids.B = 0;
  render(<AprilTagDownloadButton calibration={calibration} />);
  expect(screen.getByRole("button")).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("différents");
});
