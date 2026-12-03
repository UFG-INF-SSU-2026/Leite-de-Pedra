import { useState, type ReactNode, type Ref } from 'react'
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  useColorScheme, View, type TextInputInstance, type TextInputProps, type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const CLARO = {
  fundo: '#f3f5f4', superficie: '#ffffff', texto: '#18211d', suave: '#5a6762', linha: '#d4dbd7',
  destaque: '#1f6f5c', sobreDestaque: '#ffffff', destaqueFundo: '#dcefe8', erro: '#b3261e', erroFundo: '#f9dedc',
  verde: '#1d7a46', verdeFundo: '#dcf1e4', neutroFundo: '#e6e9e8', sombra: '0px 6px 20px rgba(24, 33, 29, 0.08)',
}
const ESCURO: typeof CLARO = {
  fundo: '#101614', superficie: '#171f1c', texto: '#e3ebe7', suave: '#95a39d', linha: '#2b3833',
  destaque: '#5fc4a8', sobreDestaque: '#0d1512', destaqueFundo: '#173a31', erro: '#f2938a', erroFundo: '#3d1815',
  verde: '#6fd39a', verdeFundo: '#143524', neutroFundo: '#26302c', sombra: 'none',
}

export function useCores() {
  return useColorScheme() === 'dark' ? ESCURO : CLARO
}

// ---------- textos para quem usa o app ----------

// 3F9A1C07B2E4 -> 3F9A 1C07 B2E4: mais fácil de ler e de ditar na catraca.
export function formatarCodigo(codigo: string) {
  return codigo.match(/.{1,4}/g)?.join(' ') ?? codigo
}

export function nomeDaFila(filaId: string) {
  return `Fila ${filaId.replace('fila-', '').toUpperCase()}`
}

export function textoEspera(segundos: number | null) {
  if (segundos == null) return null
  if (segundos < 60) return 'menos de 1 min'
  return `~${Math.round(segundos / 60)} min`
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
}

// ---------- componentes ----------

export function Marca({ tamanho = 56 }: { tamanho?: number }) {
  const cores = useCores()
  return (
    <View accessible accessibilityLabel="Leite de Pedra"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, backgroundColor: cores.destaque,
        alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: cores.sobreDestaque, fontSize: tamanho * 0.38, fontWeight: '800', letterSpacing: -0.5 }}>LP</Text>
    </View>
  )
}

export function Cartao({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const cores = useCores()
  return (
    <View style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: cores.linha, boxShadow: cores.sombra }, style]}>
      {children}
    </View>
  )
}

export function Avatar({ nome, tamanho = 48 }: { nome: string; tamanho?: number }) {
  const cores = useCores()
  return (
    <View importantForAccessibility="no-hide-descendants"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: cores.destaqueFundo,
        alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: cores.destaque, fontSize: tamanho * 0.38, fontWeight: '700' }}>{iniciais(nome)}</Text>
    </View>
  )
}

// "Passo 1 de 2": barra com um segmento por etapa.
export function Passos({ atual, total, rotulo }: { atual: number; total: number; rotulo: string }) {
  const cores = useCores()
  return (
    <View style={{ gap: 8 }} accessible accessibilityLabel={`Passo ${atual} de ${total}: ${rotulo}`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < atual ? cores.destaque : cores.linha }} />
        ))}
      </View>
      <Text style={{ color: cores.suave, fontSize: 13, fontWeight: '600' }}>Passo {atual} de {total} · {rotulo}</Text>
    </View>
  )
}

export function Tela({ children, rolar = true }: { children: ReactNode; rolar?: boolean }) {
  const cores = useCores()
  const conteudo = <View style={estilos.conteudo}>{children}</View>
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {rolar ? <ScrollView keyboardShouldPersistTaps="handled">{conteudo}</ScrollView> : conteudo}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export function Titulo({ children }: { children: ReactNode }) {
  return <Text style={[estilos.titulo, { color: useCores().texto }]}>{children}</Text>
}

export function Paragrafo({ children }: { children: ReactNode }) {
  return <Text style={[estilos.paragrafo, { color: useCores().suave }]}>{children}</Text>
}

export function Campo({ rotulo, dica, ...props }: TextInputProps & { rotulo: string; dica?: string; ref?: Ref<TextInputInstance> }) {
  const cores = useCores()
  const [focado, setFocado] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: cores.texto, fontSize: 14, fontWeight: '600' }}>{rotulo}</Text>
      <TextInput
        placeholderTextColor={cores.suave}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={rotulo}
        accessibilityHint={dica}
        onFocus={() => setFocado(true)}
        onBlur={() => setFocado(false)}
        style={[estilos.campo, { color: cores.texto, backgroundColor: cores.fundo,
          borderColor: focado ? cores.destaque : cores.linha, borderWidth: focado ? 2 : 1 }]}
        {...props}
      />
      {dica && <Text style={{ color: cores.suave, fontSize: 13 }}>{dica}</Text>}
    </View>
  )
}

export function Botao({ titulo, aoTocar, carregando, secundario, desativado }: {
  titulo: string; aoTocar: () => void; carregando?: boolean; secundario?: boolean; desativado?: boolean
}) {
  const cores = useCores()
  const inativo = desativado || carregando
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.botao,
        secundario
          ? { backgroundColor: 'transparent', borderColor: cores.linha, borderWidth: 1 }
          : { backgroundColor: cores.destaque },
        (pressed || inativo) && { opacity: 0.6 },
      ]}
    >
      {carregando
        ? <ActivityIndicator color={secundario ? cores.texto : cores.sobreDestaque} />
        : <Text style={[estilos.textoBotao, { color: secundario ? cores.texto : cores.sobreDestaque }]}>{titulo}</Text>}
    </Pressable>
  )
}

export function Erro({ mensagem }: { mensagem: string | null }) {
  const cores = useCores()
  if (!mensagem) return null
  return (
    <Text accessibilityRole="alert" style={[estilos.erro, { color: cores.erro, backgroundColor: cores.erroFundo }]}>
      {mensagem}
    </Text>
  )
}

export function Selo({ texto, ativo }: { texto: string; ativo: boolean }) {
  const cores = useCores()
  return (
    <Text style={[estilos.selo, ativo
      ? { color: cores.verde, backgroundColor: cores.verdeFundo }
      : { color: cores.suave, backgroundColor: cores.neutroFundo }]}>
      {texto}
    </Text>
  )
}

export const estilos = StyleSheet.create({
  conteudo: { padding: 20, gap: 16, flexGrow: 1 },
  titulo: { fontSize: 26, fontWeight: '700' },
  paragrafo: { fontSize: 16, lineHeight: 22 },
  campo: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 17 },
  botao: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  textoBotao: { fontSize: 17, fontWeight: '700' },
  erro: { padding: 12, borderRadius: 12, fontSize: 15, overflow: 'hidden' },
  cartao: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 16 },
  selo: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, fontSize: 13, fontWeight: '600', overflow: 'hidden' },
})
