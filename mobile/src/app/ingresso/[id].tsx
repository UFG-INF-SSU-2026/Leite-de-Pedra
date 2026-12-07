import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import type { Ingresso } from '@/api'
import { PainelFilas } from '@/Filas'
import { useSessao } from '@/sessao'
import { Erro, formatarCodigo, nomeDaFila, Paragrafo, Selo, Tela, useCores } from '@/ui'

const INTERVALO_MS = 3000

function Passo({ numero, texto }: { numero: number; texto: string }) {
  const cores = useCores()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: cores.destaqueFundo, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: cores.destaque, fontWeight: '800' }}>{numero}</Text>
      </View>
      <Text style={{ color: cores.texto, fontSize: 15, flex: 1 }}>{texto}</Text>
    </View>
  )
}

// O QR leva só o código do ingresso. Sozinho ele não abre a catraca: o
// processador também confere se o rosto lido é o do dono.
export default function TelaIngresso() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { sessao, api } = useSessao()
  const cores = useCores()
  const [ingresso, setIngresso] = useState<Ingresso | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useFocusEffect(useCallback(() => {
    if (!sessao) return
    api<Ingresso[]>('/ingressos')
      .then(meus => {
        const encontrado = meus.find(i => i.ingressoId === id)
        setIngresso(encontrado ?? null)
        setErro(encontrado ? null : 'Este ingresso não está na sua conta.')
      })
      .catch(e => setErro((e as Error).message))
  }, [api, sessao, id]))

  // Enquanto a tela está aberta, o ingresso vira "usado" ao passar na catraca.
  useFocusEffect(useCallback(() => {
    if (!sessao) return
    const atualizar = () => {
      api<Ingresso[]>('/ingressos').then(meus => setIngresso(meus.find(i => i.ingressoId === id) ?? null)).catch(() => {})
    }
    atualizar()
    const relogio = setInterval(atualizar, INTERVALO_MS)
    return () => clearInterval(relogio)
  }, [api, sessao, id]))

  if (!sessao) return <Redirect href="/entrar" />

  const usado = Boolean(ingresso?.usadoEm)

  return (
    <Tela>
      <Erro mensagem={erro} />
      {ingresso && (
        <>
          {!usado && <PainelFilas ingressoId={ingresso.ingressoId} />}

          <View style={[estilos.bilhete, { backgroundColor: cores.superficie, borderColor: cores.linha, boxShadow: cores.sombra }]}>
            <View style={[estilos.topo, { backgroundColor: usado ? cores.neutroFundo : cores.destaque }]}>
              <Text style={{ color: usado ? cores.suave : cores.sobreDestaque, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>
                LEITE DE PEDRA
              </Text>
              <Text style={{ color: usado ? cores.texto : cores.sobreDestaque, fontSize: 22, fontWeight: '800' }}>Entrada única</Text>
            </View>

            <View style={{ alignItems: 'center', gap: 14, padding: 20 }}>
              <Selo texto={usado ? 'Já usado' : 'Válido'} ativo={!usado} />
              <View style={{ padding: 16, borderRadius: 16, backgroundColor: '#ffffff', opacity: usado ? 0.3 : 1 }}
                accessible accessibilityLabel={`QR code do ingresso ${formatarCodigo(ingresso.ingressoId)}`}>
                <QRCode value={ingresso.ingressoId} size={220} color="#000000" backgroundColor="#ffffff" ecl="M" />
              </View>
              <Text selectable style={{ color: cores.texto, fontSize: 20, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] }}>
                {formatarCodigo(ingresso.ingressoId)}
              </Text>
            </View>

            {/* Picote: dois recortes nas bordas e a linha tracejada. */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[estilos.recorte, { backgroundColor: cores.fundo, marginLeft: -12 }]} />
              <View style={{ flex: 1, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: cores.linha }} />
              <View style={[estilos.recorte, { backgroundColor: cores.fundo, marginRight: -12 }]} />
            </View>

            <View style={{ padding: 20, gap: 12 }}>
              {usado ? (
                <Paragrafo>
                  Usado em {new Date(ingresso.usadoEm!).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                  {ingresso.filaEntrada ? ` na ${nomeDaFila(ingresso.filaEntrada)}` : ''}. Bom evento!
                </Paragrafo>
              ) : (
                <>
                  <Passo numero={1} texto="Vá para a fila indicada acima. Ela muda ao vivo." />
                  <Passo numero={2} texto="Mostre este QR para quem está na catraca." />
                  <Passo numero={3} texto="Olhe para a câmera. Se o rosto for o seu, a entrada é liberada." />
                </>
              )}
            </View>
          </View>
        </>
      )}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  bilhete: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  topo: { paddingHorizontal: 20, paddingVertical: 18, gap: 2 },
  recorte: { width: 24, height: 24, borderRadius: 12 },
})
