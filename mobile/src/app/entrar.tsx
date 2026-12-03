import { Redirect, router } from 'expo-router'
import { useRef, useState } from 'react'
import { Text, View, type TextInputInstance } from 'react-native'
import { useSessao } from '@/sessao'
import { Botao, Campo, Cartao, Erro, Marca, Paragrafo, Tela, useCores } from '@/ui'

export default function Entrar() {
  const { sessao, entrar } = useSessao()
  const cores = useCores()
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const campoSenha = useRef<TextInputInstance>(null)

  if (sessao) return <Redirect href="/" />

  async function enviar() {
    setErro(null)
    setEnviando(true)
    try {
      await entrar(login.trim().toLowerCase(), senha)
      router.replace('/')
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Tela>
      <View style={{ alignItems: 'center', gap: 14, marginTop: 64, marginBottom: 12 }}>
        <Marca tamanho={72} />
        <Text accessibilityRole="header" style={{ color: cores.texto, fontSize: 28, fontWeight: '800' }}>Leite de Pedra</Text>
        <Paragrafo>Entre para ver seus ingressos.</Paragrafo>
      </View>

      <Cartao>
        <Campo rotulo="Usuário" value={login} onChangeText={setLogin} autoComplete="username" textContentType="username"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => campoSenha.current?.focus()} />
        <Campo ref={campoSenha} rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password"
          textContentType="password" onSubmitEditing={enviar} returnKeyType="go" />
        <Erro mensagem={erro} />
        <Botao titulo="Entrar" aoTocar={enviar} carregando={enviando} desativado={!login || !senha} />
      </Cartao>

      <View style={{ gap: 10, marginTop: 8 }}>
        <Text style={{ color: cores.suave, textAlign: 'center', fontSize: 15 }}>Primeira vez por aqui?</Text>
        <Botao titulo="Criar minha conta" aoTocar={() => router.push('/cadastro')} secundario />
      </View>
    </Tela>
  )
}
