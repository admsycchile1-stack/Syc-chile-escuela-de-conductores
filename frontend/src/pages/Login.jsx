import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { HiOutlineArrowRight, HiOutlineEye, HiOutlineEyeOff } from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';
import Brand from '../components/Layout/Brand';

const Login = () => {
  const { login, usuario } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (usuario) return <Navigate to="/" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
    } catch (err) {
      setError(err.response?.data?.error || 'No pudimos iniciar sesión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="syc-login">
      <div className="syc-login-main">
        <Brand round />
        <div className="syc-login-form">
          <h1>Iniciar sesión</h1>
          <p>Ingresa al panel de gestión de tu escuela.</p>
          {error && <p className="syc-login-error" role="alert">{error}</p>}
          <form onSubmit={handleSubmit}>
            <div>
              <label className="label-field" htmlFor="login-email">Correo electrónico</label>
              <input id="login-email" type="email" autoComplete="username"
                className="input-field" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            <div>
              <label className="label-field" htmlFor="login-password">Contraseña</label>
              <div className="syc-password">
                <input id="login-password" type={visible ? 'text' : 'password'} autoComplete="current-password"
                  className="input-field" value={password} onChange={(event) => setPassword(event.target.value)} required />
                <button type="button" onClick={() => setVisible(!visible)}
                  aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                  {visible ? <HiOutlineEyeOff aria-hidden="true" /> : <HiOutlineEye aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button id="login-submit" type="submit" className="btn-primary syc-login-submit" disabled={loading}>
              {loading ? 'Ingresando…' : 'Ingresar'} <HiOutlineArrowRight aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
      <div className="syc-login-photo" aria-hidden="true">
        <img src={process.env.PUBLIC_URL + '/ruta-syc.webp'} alt="" />
      </div>
    </main>
  );
};

export default Login;
