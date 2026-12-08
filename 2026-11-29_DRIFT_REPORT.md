## README.md

- La autorización de operaciones de albergue podía comprobar una sede distinta de la usada por la transacción. Se vinculó la comprobación al recurso de cada operación.
- El formulario de apertura rechazaba aforos enteros por la combinación del mínimo y el incremento del campo. Se corrigieron el formulario y la validación del servidor.
- La recarga de catálogos podía sustituir el donante seleccionado y los errores de carga inicial dejaban el panel esperando. Se corrigieron ambos flujos.
- La actualización de sesión podía devolver la navegación al módulo inicial aun cuando el operador seguía siendo el mismo. Se ajustó el restablecimiento del módulo al cambio de identidad o rol.
