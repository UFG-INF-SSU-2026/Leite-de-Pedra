import { Redirect, router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Conta, Ingresso } from '@/api'
import { PainelFilas } from '@/Filas'
import { ROTULO_PAPEL, useSessao } from '@/sessao'
import { Avatar, Botao, Cartao, Erro, formatarCodigo, nomeDaFila, Paragrafo, Selo, useCores } from '@/ui'

function quando(valor: string) {
  return new Date(valor).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Ingressos() {
  const { sessao, api, sair } = useSessao()
  const cores = useCores()
  const [conta, setConta] = useState<Conta | null>(null)
  const [ingressos, setIngressos] = useState<Ingresso[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [comprando, setComprando] = useState(false)

  const carregar = useCallback(async () => {
    if (!sessao) return
    try {
      const [eu, meus] = await Promise.all([api<Conta>('/eu'), api<Ingresso[]>('/ingressos')])
      setConta(eu)
      setIngressos(meus)
      setErro(null)
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [api, sessao])

  // Recarrega ao voltar para a tela: o ingresso pode ter sido usado na catraca.
  useFocusEffect(useCallback(() => { carregar() }, [carregar]))

  if (!sessao) return <Redirect href="/entrar" />

  async function atualizar() {
    setAtualizando(true)
    await carregar()
    setAtualizando(false)
  }

  async function comprar() {
    setComprando(true)
    setErro(null)
    try {
      const { ingressoId } = await api<{ ingressoId: string }>('/ingressos', { metodo: 'POST' })
      await carregar()
      router.push({ pathname: '/ingresso/[id]', params: { id: ingressoId } })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setComprando(false)
    }
  }

  const disponiveis = ingressos?.filter(i => !i.usadoEm) ?? []
  const usados = ingressos?.filter(i => i.usadoEm) ?? []

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={estilos.conteudo}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} tintColor={cores.destaque} />}>
        {conta && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar nome={conta.nome} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: cores.texto, fontSize: 22, fontWeight: '800' }}>Olá, {conta.nome.split(' ')[0]}!</Text>
              <Text style={{ color: cores.suave, fontSize: 15 }}>@{conta.login}</Text>
            </View>
            {conta.papel !== 'cliente' && <Selo texto={ROTULO_PAPEL[conta.papel]} ativo />}
          </View>
        )}
        <Erro mensagem={erro} />
        {conta?.papel === 'validador' && <Botao titulo="Abrir a catraca" aoTocar={() => router.replace('/catraca')} />}
        <PainelFilas />

        {ingressos && !disponiveis.length ? (
          <Cartao style={{ alignItems: 'center' }}>
            <Text style={{ color: cores.texto, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Garanta sua entrada</Text>
            <Paragrafo>Compre o ingresso aqui pelo app. Na entrada, é só mostrar o QR e olhar para a câmera.</Paragrafo>
            <View style={{ alignSelf: 'stretch' }}>
              <Botao titulo="Comprar ingresso" aoTocar={comprar} carregando={comprando} />
            </View>
          </Cartao>
        ) : (
          <>
            <Text style={[estilos.secao, { color: cores.suave }]}>Para usar</Text>
            {disponiveis.map(i => <CartaoIngresso key={i.ingressoId} ingresso={i} />)}
            {ingressos && <Botao titulo="Comprar outro ingresso" aoTocar={comprar} carregando={comprando} secundario />}
          </>
        )}

        {usados.length > 0 && <Text style={[estilos.secao, { color: cores.suave }]}>Já usados</Text>}
        {usados.map(i => <CartaoIngresso key={i.ingressoId} ingresso={i} />)}

        <View style={{ marginTop: 24 }}>
          <Botao titulo="Sair da conta" aoTocar={sair} secundario />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

// Com cara de ingresso: o canhoto colorido à esquerda e o picote antes da ação.
function CartaoIngresso({ ingresso }: { ingresso: Ingresso }) {
  const cores = useCores()
  const usado = Boolean(ingresso.usadoEm)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={usado ? `Ingresso usado em ${quando(ingresso.usadoEm!)}` : 'Ingresso para usar. Toque para mostrar o QR'}
      onPress={() => router.push({ pathname: '/ingresso/[id]', params: { id: ingresso.ingressoId } })}
      style={({ pressed }) => [estilos.ingresso, { backgroundColor: cores.superficie, borderColor: cores.linha,
        boxShadow: cores.sombra, opacity: usado ? 0.7 : 1 }, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      <View style={[estilos.canhoto, { backgroundColor: usado ? cores.linha : cores.destaque }]} />
      <View style={{ flex: 1, gap: 6, paddingVertical: 18, paddingLeft: 16 }}>
        <Text style={{ color: cores.suave, fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>LEITE DE PEDRA</Text>
        <Text style={{ color: cores.texto, fontSize: 18, fontWeight: '700' }}>Entrada única</Text>
        <Text style={{ color: cores.suave, fontSize: 14 }}>
          {usado
            ? `Usado em ${quando(ingresso.usadoEm!)}${ingresso.filaEntrada ? ` · ${nomeDaFila(ingresso.filaEntrada)}` : ''}`
            : `Comprado em ${quando(ingresso.emitidoEm)}`}
        </Text>
        <Text style={{ color: cores.suave, fontSize: 13, fontVariant: ['tabular-nums'], letterSpacing: 1 }}>
          {formatarCodigo(ingresso.ingressoId)}
        </Text>
      </View>
      <View style={[estilos.picote, { borderColor: cores.linha }]} />
      <View style={{ width: 84, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {usado
          ? <Selo texto="Usado" ativo={false} />
          : <Text style={{ color: cores.destaque, fontSize: 15, fontWeight: '700' }}>Ver QR ›</Text>}
      </View>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  conteudo: { padding: 20, gap: 14 },
  secao: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  ingresso: { flexDirection: 'row', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  canhoto: { width: 8 },
  picote: { borderLeftWidth: 1.5, borderStyle: 'dashed', marginVertical: 12 },
})
