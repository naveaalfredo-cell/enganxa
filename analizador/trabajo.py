"""Un trabajo largo en segundo plano, de uno en uno, que el panel puede seguir."""
from __future__ import annotations

import threading
import traceback

import nucleo as n


class Trabajo:
    def __init__(self, hacer, nombre: str):
        self.hacer, self.nombre = hacer, nombre
        self.cerrojo = threading.Lock()
        self.paso = self.error = ""
        self.vez = 0  # trabajos terminados: el panel sabe así que acabó uno

    def estado(self) -> dict:
        return {"paso": self.paso, "error": self.error, "vez": self.vez}

    def empezar(self, *a) -> None:
        with self.cerrojo:
            if self.paso:
                raise n.ErrorEnganxa("Ya hay uno en marcha. Espera a que termine.")
            self.paso, self.error = self.nombre, ""
        threading.Thread(target=self._correr, args=a, daemon=True).start()

    def _correr(self, *a) -> None:
        try:
            self.hacer(self, *a)
        except n.ErrorEnganxa as e:
            self.error = str(e)
        except Exception as e:
            traceback.print_exc()
            self.error = f"Fallo inesperado ({type(e).__name__})."
        finally:
            with self.cerrojo:
                self.vez += 1
                self.paso = ""
