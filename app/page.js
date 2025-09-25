'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../utils/supabase'

// Horarios de ejemplo que deben existir en la tabla 'horarios' de Supabase
const HORARIOS_FIJOS = [
  { id: 1, hora_ingreso: '08:00:00', hora_salida: '18:00:00' }, 
  { id: 2, hora_ingreso: '09:00:00', hora_salida: '20:00:00' }, 
];

export default function Home() {
  const [usuarios, setUsuarios] = useState([])
  
  // Estado para la CREACIÓN de usuarios
  const [newNombre, setNewNombre] = useState('')
  const [newEdad, setNewEdad] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  
  // Estado para la EDICIÓN de datos relacionados
  const [usuarioEditando, setUsuarioEditando] = useState(null) 
  
  // Estados para la CREACIÓN MANUAL DE CARGO
  const [newCargoNombre, setNewCargoNombre] = useState('')
  const [newCargoSueldo, setNewCargoSueldo] = useState('')
  
  const [selectedHorarioId, setSelectedHorarioId] = useState('') 
  
  // NUEVOS ESTADOS PARA TICKEO
  const [newTickeoHora, setNewTickeoHora] = useState(new Date().toTimeString().split(' ')[0].substring(0, 5)) 
  const [newTickeoTipo, setNewTickeoTipo] = useState('entrada') 
  
  const [errorMsg, setErrorMsg] = useState('')

  // 1. FUNCIÓN DE CARGA: CONSULTA CORREGIDA (Una sola línea para evitar PGRST100/Error 400)
  const fetchUsuarios = async () => {
    setErrorMsg('')
    
    // Consulta optimizada y en una sola línea. Incluye id_horarios para resolver la relación.
    const selectQuery = '*, id_horarios, cargos_usuarios(fecha_inicio, cargos(id, cargo, sueldo)), horarios(id, hora_ingreso, hora_salida), tickeos(fecha, hora, tipo)';

    const { data, error } = await supabase
      .from('usuarios')
      .select(selectQuery)
      .order('fecha', { foreignTable: 'tickeos', ascending: false })
      .order('hora', { foreignTable: 'tickeos', ascending: false });

    if (error) {
      console.error('Error fetching users (Check RLS!):', error)
      setErrorMsg(`Error de Carga (${error.code || 'PGRST100'}). Revisa la consola. Asegúrate de tener políticas RLS de SELECT en todas las tablas.`);
      setUsuarios([])
    } else {
      setUsuarios(data)
    }
  }

  useEffect(() => {
    fetchUsuarios()
  }, [])

  // --- OPERACIONES DE TICKEO ---
  const addTickeo = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    
    if (!usuarioEditando || !newTickeoHora || !newTickeoTipo) return;

    const { error } = await supabase
      .from('tickeos')
      .insert({
        id_usuario: usuarioEditando,
        fecha: new Date().toISOString().split('T')[0], 
        hora: newTickeoHora,
        tipo: newTickeoTipo,
      });

    if (error) {
      console.error('Error al registrar tickeo:', error);
      setErrorMsg(`Error al registrar tickeo: ${error.message}. (Verifica RLS INSERT en tickeos)`);
    } else {
      alert(`Tickeo de ${newTickeoTipo} registrado para hoy.`);
      fetchUsuarios(); 
    }
  };


  // --- OPERACIONES DE ASIGNACIÓN (RELACIONES) ---

  const asignarCargo = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    
    if (!usuarioEditando || !newCargoNombre || !newCargoSueldo) return;

    // 1. INSERTAR EL NUEVO CARGO
    const { data: cargoData, error: cargoError } = await supabase
      .from('cargos')
      .insert({
        cargo: newCargoNombre,
        sueldo: parseInt(newCargoSueldo),
      })
      .select('id') 
      .single();

    if (cargoError) {
      console.error('Error al insertar cargo:', cargoError);
      setErrorMsg(`Error al crear cargo: ${cargoError.message}. (Verifica RLS INSERT en cargos)`);
      return;
    }
    
    const newCargoId = cargoData.id;

    // 2. INSERTAR LA RELACIÓN EN cargos_usuarios
    const { error: relError } = await supabase
      .from('cargos_usuarios')
      .insert({
        id_usuario: usuarioEditando,
        id_cargo: newCargoId,
        fecha_inicio: new Date().toISOString().split('T')[0]
      });

    if (relError) {
      console.error('Error al asignar cargo:', relError);
      setErrorMsg(`Error al asignar cargo: ${relError.message}. (Verifica RLS INSERT en cargos_usuarios)`);
    } else {
      alert(`Cargo '${newCargoNombre}' asignado correctamente.`);
      setNewCargoNombre('');
      setNewCargoSueldo('');
      fetchUsuarios(); 
    }
  };

  const asignarHorario = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    
    if (!usuarioEditando || !selectedHorarioId) return;

    const { error } = await supabase
      .from('usuarios')
      .update({ id_horarios: selectedHorarioId }) 
      .eq('id', usuarioEditando);

    if (error) {
      console.error('Error al asignar horario:', error);
      setErrorMsg(`Error al asignar horario: ${error.message}. (Verifica RLS UPDATE en usuarios y que el ID exista en horarios)`);
    } else {
      alert(`Horario asignado correctamente.`);
      fetchUsuarios(); 
    }
  };

  // --- Funciones CRUD de Usuarios (Básicas) ---
  
  const addUsuario = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    if (!newNombre || !newEmail || !newPassword) return

    const { error } = await supabase
      .from('usuarios')
      .insert({ 
        nombre: newNombre, 
        edad: parseInt(newEdad) || null,
        email: newEmail,
        contraseña: newPassword,
        id_horarios: null
      })

    if (error) {
      console.error('Error adding user:', error)
      setErrorMsg(`Error al crear usuario: ${error.message}. (Verifica RLS INSERT en usuarios)`) 
    } else {
      setNewNombre('')
      setNewEdad('')
      setNewEmail('')
      setNewPassword('')
      fetchUsuarios() 
    }
  }

  const updateUsuario = async (id, currentName, currentEmail) => {
    const newName = prompt(`Ingrese el nuevo nombre para ${currentName}:`, currentName)
    const newEmail = prompt(`Ingrese el nuevo email para ${currentName}:`, currentEmail)

    if (newName && newEmail) {
      const { error } = await supabase
        .from('usuarios')
        .update({ nombre: newName, email: newEmail }) 
        .eq('id', id)

      if (error) {
        console.error('Error updating user:', error)
        setErrorMsg(`Error al actualizar usuario: ${error.message}. (Verifica RLS UPDATE en usuarios)`)
      }
      else fetchUsuarios()
    }
  }

  // FUNCIÓN DE BORRADO CORREGIDA: Elimina dependencias primero para evitar el error de Clave Foránea
  const deleteUsuario = async (id, name) => {
    if (window.confirm(`¿Estás seguro de que quieres eliminar al usuario: ${name}? Esta acción eliminará sus datos asociados.`)) {
        setErrorMsg('');

        // 1. Eliminar tickeos (Dependencia 1)
        const { error: tickeoError } = await supabase
            .from('tickeos')
            .delete()
            .eq('id_usuario', id);
            
        if (tickeoError) {
            console.error('Error deleting tickeos:', tickeoError);
            setErrorMsg(`Error al eliminar tickeos: ${tickeoError.message}.`);
            return;
        }

        // 2. Eliminar cargos_usuarios (Dependencia 2)
        const { error: cargoRelError } = await supabase
            .from('cargos_usuarios')
            .delete()
            .eq('id_usuario', id);

        if (cargoRelError) {
            console.error('Error deleting cargo relations:', cargoRelError);
            setErrorMsg(`Error al eliminar relaciones de cargo: ${cargoRelError.message}.`);
            return;
        }

        // 3. Eliminar el USUARIO (El registro principal)
        const { error: userError } = await supabase
            .from('usuarios')
            .delete()
            .eq('id', id);

        if (userError) {
            console.error('Error deleting user:', userError);
            setErrorMsg(`Error al eliminar usuario: ${userError.message}. (Verifica RLS DELETE en usuarios)`);
        } else {
            fetchUsuarios(); 
        }
    }
  }

  // --- JSX DEL COMPONENTE ---

  return (
    <main className="flex min-h-screen flex-col items-center justify-start p-10 bg-gray-50 text-gray-900">
      <h1 className="text-4xl font-bold mb-8">Administración de Personal</h1>
      
      {errorMsg && (
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6 w-full max-w-4xl" role="alert">
          <p className="font-bold">¡Error!</p>
          <p>{errorMsg}</p>
        </div>
      )}
      
      {/* Formulario de Creación */}
      <form onSubmit={addUsuario} className="mb-10 p-6 bg-white rounded-lg shadow-md w-full max-w-2xl grid grid-cols-2 gap-4">
        <input type="text" value={newNombre} onChange={(e) => setNewNombre(e.target.value)} placeholder="Nombre" className="p-2 border rounded text-black" required/>
        <input type="number" value={newEdad} onChange={(e) => setNewEdad(e.target.value)} placeholder="Edad" className="p-2 border rounded text-black"/>
        <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email" className="p-2 border rounded text-black" required/>
        <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Contraseña" className="p-2 border rounded text-black" required/>
        <button type="submit" className="col-span-2 p-3 bg-blue-600 text-white rounded hover:bg-blue-700 font-semibold">
          Crear Nuevo Usuario
        </button>
      </form>

      {/* --- Formulario de Edición de Atributos Relacionados y Tickeo --- */}
      {usuarioEditando && (
        <div className="mb-10 p-6 bg-yellow-50 rounded-lg shadow-lg w-full max-w-5xl">
          <h3 className="text-2xl font-semibold mb-4">Asignar Atributos y Registrar Tickeo (ID: {usuarioEditando})</h3>
          
          <div className="grid grid-cols-3 gap-4">
            
            {/* 1. Registrar Tickeo */}
            <form onSubmit={addTickeo} className="p-4 border rounded-md bg-white col-span-1">
              <label className="block text-sm font-bold mb-2 text-green-700">Registrar Tickeo (Hoy)</label>
              
              <div className='flex space-x-2 mb-3'>
                <input 
                  type="time" 
                  value={newTickeoHora} 
                  onChange={(e) => setNewTickeoHora(e.target.value)} 
                  className="w-1/2 p-2 border rounded text-black" 
                  required
                />
                <select 
                  value={newTickeoTipo} 
                  onChange={(e) => setNewTickeoTipo(e.target.value)} 
                  className="w-1/2 p-2 border rounded text-black" 
                  required
                >
                  <option value="entrada">Entrada</option>
                  <option value="salida">Salida</option>
                </select>
              </div>
              
              <button type="submit" className="w-full p-2 bg-green-700 text-white rounded hover:bg-green-800 font-bold">
                Guardar Tickeo
              </button>
            </form>

            {/* 2. Asignar Cargo (Ingreso Manual) */}
            <form onSubmit={asignarCargo} className="p-4 border rounded-md bg-white col-span-1">
              <label className="block text-sm font-medium mb-2">Crear y Asignar Nuevo Cargo</label>
              <input 
                type="text" 
                value={newCargoNombre} 
                onChange={(e) => setNewCargoNombre(e.target.value)} 
                placeholder="Nombre del Cargo" 
                className="w-full p-2 border rounded mb-2 text-black" 
                required
              />
              <input 
                type="number" 
                value={newCargoSueldo} 
                onChange={(e) => setNewCargoSueldo(e.target.value)} 
                placeholder="Sueldo" 
                className="w-full p-2 border rounded mb-3 text-black" 
                required
              />
              <button type="submit" className="w-full p-2 bg-green-600 text-white rounded hover:bg-green-700">
                Crear y Guardar Cargo
              </button>
            </form>

            {/* 3. Asignar Horario (Fijos) */}
            <form onSubmit={asignarHorario} className="p-4 border rounded-md bg-white col-span-1">
              <label className="block text-sm font-medium mb-2">Asignar Horario Fijo</label>
              <select 
                value={selectedHorarioId}
                onChange={(e) => setSelectedHorarioId(e.target.value)}
                className="w-full p-2 border rounded mb-3 text-black"
                required
              >
                <option value="">Seleccione un Horario</option>
                {/* Usamos el arreglo fijo */}
                {HORARIOS_FIJOS.map(h => (
                  <option key={h.id} value={h.id}>
                    {h.hora_ingreso.substring(0, 5)} - {h.hora_salida.substring(0, 5)}
                  </option>
                ))}
              </select>
              <button type="submit" className="w-full p-2 bg-purple-600 text-white rounded hover:bg-purple-700">
                Guardar Horario
              </button>
            </form>
          </div>
          <button 
            onClick={() => setUsuarioEditando(null)} 
            className="mt-4 p-2 w-full bg-gray-300 text-gray-800 rounded hover:bg-gray-400"
          >
            Cancelar Edición y Cerrar
          </button>
        </div>
      )}
      
      {/* --- Lista de Usuarios y sus Detalles --- */}
      <h2 className="text-3xl font-semibold mb-6">Lista de Usuarios ({usuarios.length})</h2>
      <div className="w-full max-w-4xl space-y-6">
        {usuarios.map((usuario) => {
          // Acceder a los datos de la relación
          const cargoActual = usuario.cargos_usuarios?.[0]?.cargos;
          const horario = usuario.horarios; 
          const tickeos = usuario.tickeos || [];
          
          return (
            <div key={usuario.id} className="p-6 bg-white border rounded-lg shadow-xl">
              <div className="flex justify-between items-start border-b pb-4 mb-4">
                {/* Información Principal del Usuario */}
                <div>
                  <strong className="text-xl">{usuario.nombre}</strong> 
                  <span className="text-md text-gray-600"> (ID: {usuario.id} | {usuario.edad} años)</span>
                  <p className="text-md text-gray-800">{usuario.email}</p>
                </div>
                {/* Botones CRUD y Edición */}
                <div className="space-x-2 flex-shrink-0 flex items-center">
                  <button 
                    onClick={() => setUsuarioEditando(usuario.id)} 
                    className="p-2 bg-yellow-400 text-gray-800 rounded text-sm hover:bg-yellow-500 transition font-bold"
                  >
                    Asignar/Tickear
                  </button>
                  <button onClick={() => updateUsuario(usuario.id, usuario.nombre, usuario.email)} className="p-2 bg-yellow-500 text-white rounded text-sm hover:bg-yellow-600 transition">
                    Datos Básicos
                  </button>
                  <button onClick={() => deleteUsuario(usuario.id, usuario.nombre)} className="p-2 bg-red-600 text-white rounded text-sm hover:bg-red-700 transition">
                    Eliminar
                  </button>
                </div>
              </div>

              {/* Detalles Relacionados - TODO EN NEGRO Y CLARO */}
              <div className="grid grid-cols-3 gap-4 text-sm">
                
                {/* Cargo y Sueldo */}
                <div>
                  <h4 className="font-semibold mb-1">Cargo Asignado</h4>
                  <p>
                    <span className="font-medium">Puesto:</span> 
                    <strong className="text-lg font-extrabold ml-1 text-black">{cargoActual?.cargo || 'N/A'}</strong>
                  </p>
                  <p>
                    <span className="font-medium">Sueldo:</span>
                    <strong className="text-lg font-extrabold ml-1 text-black">${cargoActual?.sueldo || 'N/A'}</strong>
                  </p>
                  <p className="text-xs text-gray-600 mt-1">
                    Inicio: {usuario.cargos_usuarios?.[0]?.fecha_inicio || 'N/A'}
                  </p>
                </div>

                {/* Horario */}
                <div>
                  <h4 className="font-semibold mb-1">Horario Asignado</h4>
                  <p>
                    <span className="font-medium">Ingreso:</span>
                    <strong className="text-lg font-extrabold ml-1 text-black">{horario?.hora_ingreso?.substring(0, 5) || 'N/A'}</strong>
                  </p>
                  <p>
                    <span className="font-medium">Salida:</span>
                    <strong className="text-lg font-extrabold ml-1 text-black">{horario?.hora_salida?.substring(0, 5) || 'N/A'}</strong>
                  </p>
                </div>
                
                {/* Tickeos */}
                <div>
                  <h4 className="font-semibold mb-1">Tickeos Totales: ({tickeos.length})</h4>
                  {/* Se muestran los 3 tickeos más recientes */}
                  <ul className='list-none'>
                    {tickeos.slice(0, 3).map((t, index) => ( 
                      <li key={index} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-gray-500 text-sm">
                          <strong className="text-base text-black font-extrabold">{t.fecha}</strong> a las 
                          <strong className="text-base text-black font-extrabold ml-1">{t.hora.substring(0, 5)}</strong> 
                          (<span className="font-extrabold text-black">{t.tipo.toUpperCase()}</span>)
                      </li>
                    ))}
                  </ul>
                  {tickeos.length === 0 && <p className="text-gray-600">Sin registros de tickeo.</p>}
                  {tickeos.length > 3 && <p className="text-xs text-gray-600 mt-1">... y {tickeos.length - 3} más.</p>}
                </div>
              </div>
            </div>
          )
        })}
        {usuarios.length === 0 && !errorMsg && <p className="text-center text-gray-600">No hay usuarios registrados.</p>}
      </div>
    </main>
  )
}